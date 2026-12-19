mod genie;
mod media;
mod moodboard;
mod shell;
mod system_status;
mod taskbar;
mod tray;

use std::sync::atomic::{AtomicBool, AtomicI32, AtomicU32, AtomicU64, Ordering};
use std::sync::{Condvar, Mutex, OnceLock};
use std::thread;
use std::time::{Duration, Instant};

use serde::Serialize;
use sysinfo::Networks;
use tauri::{Emitter, Manager, WebviewUrl, WebviewWindowBuilder};
use windows_sys::Win32::Foundation::{HWND, RECT};
use windows_sys::Win32::UI::Accessibility::{SetWinEventHook, UnhookWinEvent, HWINEVENTHOOK};
use windows_sys::Win32::System::Threading::{GetCurrentProcess, GetCurrentThreadId, SetProcessWorkingSetSize};
use windows_sys::Win32::UI::Input::KeyboardAndMouse::{
    RegisterHotKey, UnregisterHotKey, MOD_ALT, MOD_CONTROL, MOD_NOREPEAT, VK_SPACE,
};
use windows_sys::Win32::UI::WindowsAndMessaging::{
    DispatchMessageW, GetForegroundWindow, GetMessageW, GetWindowTextLengthW, GetWindowTextW,
    PostThreadMessageW, SystemParametersInfoW, TranslateMessage, EVENT_OBJECT_LOCATIONCHANGE,
    EVENT_SYSTEM_FOREGROUND, EVENT_SYSTEM_MOVESIZEEND, MSG, SPI_GETWORKAREA,
    WINEVENT_OUTOFCONTEXT, WINEVENT_SKIPOWNPROCESS, WM_APP, WM_HOTKEY,
};

const TOPBAR_HEIGHT: f64 = 30.0;
const TOPBAR_EXPANDED_HEIGHT: f64 = 640.0;
const DOCK_WINDOW_HEIGHT: f64 = 240.0;
const DOCK_BOTTOM_MARGIN: f64 = 8.0;
const DOCK_PILL_HEIGHT: f64 = 56.0;
const DOCK_ICON_SIZE: f64 = 48.0;
const DOCK_GAP: f64 = 6.0;
const DOCK_PADDING_X: f64 = 8.0;
const DOCK_BORDER: f64 = 1.0;
const DOCK_DIVIDER_EXTRA: f64 = 16.0;
const DOCK_RESERVED_HEIGHT: f64 = DOCK_PILL_HEIGHT + DOCK_BOTTOM_MARGIN;

const MONITOR_TICK: Duration = Duration::from_millis(1500);
const WEBVIEW_BROWSER_ARGS: &str = "--disable-features=msEdgeSidebarV2,Translate,OptimizationHints,MediaRouter,CalculateNativeWinOcclusion,msWebOOUI,msPdfOOUI,SpareRendererForSitePerProcess --disable-background-networking --disable-component-update --disable-extensions --disable-sync --disable-speech-api --disable-gpu-shader-disk-cache --renderer-process-limit=1 --disk-cache-size=1 --media-cache-size=1 --js-flags=--max-old-space-size=64";

static MONITOR_PHYS_X: AtomicI32 = AtomicI32::new(0);
static MONITOR_PHYS_Y: AtomicI32 = AtomicI32::new(0);
static MONITOR_PHYS_W: AtomicI32 = AtomicI32::new(1920);
static MONITOR_PHYS_H: AtomicI32 = AtomicI32::new(1080);
static MONITOR_SCALE_MILLI: AtomicI32 = AtomicI32::new(1000);
static MONITOR_RUNNING: AtomicBool = AtomicBool::new(false);
static MERGE_TITLEBAR_ENABLED: AtomicBool = AtomicBool::new(true);
static AUTOHIDE_TOPBAR_TABBED: AtomicBool = AtomicBool::new(false);

#[derive(Serialize, Clone, Copy, PartialEq, Eq)]
struct ActiveWindowState {
    has_window: bool,
    maximized: bool,
    merged: bool,
}

#[inline]
fn pill_width_logical(item_count: usize) -> f64 {
    let count = (item_count + 2).max(1) as f64;
    DOCK_BORDER * 2.0
        + DOCK_PADDING_X * 2.0
        + DOCK_ICON_SIZE * count
        + DOCK_GAP * (count - 1.0)
        + DOCK_DIVIDER_EXTRA * 2.0
}

fn sync_dock_pill_width(item_count: usize) {
    let phys_x = MONITOR_PHYS_X.load(Ordering::Relaxed);
    let phys_w = MONITOR_PHYS_W.load(Ordering::Relaxed);
    let scale = MONITOR_SCALE_MILLI.load(Ordering::Relaxed) as f64 / 1000.0;
    let pill_w_phys = ((pill_width_logical(item_count) * scale).round() as i32)
        .clamp(1, (phys_w - 16).max(1));
    let left = phys_x + (phys_w - pill_w_phys) / 2;
    shell::update_dock_pill_bounds(left, left + pill_w_phys);
}

struct NetworkState {
    networks: Option<Networks>,
    last_tick: Instant,
    last_rx: u64,
    last_tx: u64,
}

#[derive(Serialize, Clone, Copy, PartialEq)]
struct NetworkStats {
    down_bps: f64,
    up_bps: f64,
    total_bytes: u64,
}

fn network_totals(networks: &Networks) -> (u64, u64) {
    networks.iter().fold((0u64, 0u64), |(rx, tx), (_, data)| {
        (
            rx.saturating_add(data.total_received()),
            tx.saturating_add(data.total_transmitted()),
        )
    })
}

fn init_network_state() -> NetworkState {
    match Networks::new_with_refreshed_list() {
        Ok(networks) => {
            let (rx, tx) = network_totals(&networks);
            NetworkState {
                networks: Some(networks),
                last_tick: Instant::now(),
                last_rx: rx,
                last_tx: tx,
            }
        }
        Err(_) => NetworkState {
            networks: None,
            last_tick: Instant::now(),
            last_rx: 0,
            last_tx: 0,
        },
    }
}

fn sample_network_stats(state: &Mutex<NetworkState>) -> NetworkStats {
    let mut guard = match state.lock() {
        Ok(guard) => guard,
        Err(poisoned) => poisoned.into_inner(),
    };

    let Some(networks) = guard.networks.as_mut() else {
        return NetworkStats {
            down_bps: 0.0,
            up_bps: 0.0,
            total_bytes: 0,
        };
    };

    networks.refresh(true);
    let (rx_total, tx_total) = network_totals(networks);

    let now = Instant::now();
    let elapsed = now
        .duration_since(guard.last_tick)
        .as_secs_f64()
        .clamp(0.05, 60.0);

    let rx_diff = rx_total.saturating_sub(guard.last_rx);
    let tx_diff = tx_total.saturating_sub(guard.last_tx);

    guard.last_tick = now;
    guard.last_rx = rx_total;
    guard.last_tx = tx_total;

    NetworkStats {
        down_bps: rx_diff as f64 / elapsed,
        up_bps: tx_diff as f64 / elapsed,
        total_bytes: rx_total.saturating_add(tx_total),
    }
}

fn read_active_window_title() -> String {
    unsafe {
        let hwnd = GetForegroundWindow();
        if hwnd.is_null() {
            return "Desktop".to_string();
        }

        let len = GetWindowTextLengthW(hwnd);
        if len <= 0 {
            return "Desktop".to_string();
        }

        let mut buffer = vec![0u16; len as usize + 1];
        let copied = GetWindowTextW(hwnd, buffer.as_mut_ptr(), len + 1);
        if copied <= 0 {
            return "Desktop".to_string();
        }

        let title = String::from_utf16_lossy(&buffer[..copied as usize]);
        let trimmed = title.trim();
        if trimmed.is_empty() || trimmed == "Program Manager" {
            "Desktop".to_string()
        } else {
            trimmed.to_string()
        }
    }
}

/// Unified Rust background monitor: pushes Tauri events only when state changes.
fn trim_working_set() {
    unsafe {
        SetProcessWorkingSetSize(GetCurrentProcess(), usize::MAX, usize::MAX);
    }
    // Cooldown so rapid popup closes don't spam full process-list scans
    static LAST_TRIM_EPOCH: AtomicU64 = AtomicU64::new(0);
    let now_s = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let prev_s = LAST_TRIM_EPOCH.load(Ordering::Relaxed);
    if now_s.saturating_sub(prev_s) < 30 {
        return;
    }
    LAST_TRIM_EPOCH.store(now_s, Ordering::Relaxed);

    // Also trim descendant msedgewebview2.exe processes where most of the RAM sits
    thread::spawn(|| {
        use std::collections::{HashMap, HashSet, VecDeque};
        use sysinfo::{Pid, ProcessRefreshKind, ProcessesToUpdate, System};
        use windows_sys::Win32::Foundation::CloseHandle;
        use windows_sys::Win32::System::Threading::{
            OpenProcess, PROCESS_QUERY_LIMITED_INFORMATION, PROCESS_SET_QUOTA,
        };

        let Ok(mut sys) = System::new() else {
            return;
        };
        sys.refresh_processes_specifics(
            ProcessesToUpdate::All,
            true,
            ProcessRefreshKind::nothing(),
        );
        let root_pid = Pid::from_u32(std::process::id());
        let mut children: HashMap<Pid, Vec<Pid>> = HashMap::new();
        for (pid, proc_info) in sys.processes() {
            if let Some(parent) = proc_info.parent() {
                children.entry(parent).or_default().push(*pid);
            }
        }
        let mut queue = VecDeque::new();
        let mut seen = HashSet::new();
        queue.push_back(root_pid);
        seen.insert(root_pid);
        while let Some(curr) = queue.pop_front() {
            if let Some(list) = children.get(&curr) {
                for &child in list {
                    if !seen.insert(child) {
                        continue;
                    }
                    queue.push_back(child);
                    let is_webview = sys
                        .process(child)
                        .map(|pr| pr.name().to_string_lossy().to_ascii_lowercase().contains("webview2"))
                        .unwrap_or(false);
                    if is_webview {
                        unsafe {
                            let h = OpenProcess(
                                PROCESS_SET_QUOTA | PROCESS_QUERY_LIMITED_INFORMATION,
                                0,
                                child.as_u32(),
                            );
                            if !h.is_null() {
                                SetProcessWorkingSetSize(h, usize::MAX, usize::MAX);
                                CloseHandle(h);
                            }
                        }
                    }
                }
            }
        }
    });
}

fn emit_to_topbars<S: Serialize + Clone>(app: &tauri::AppHandle, event: &str, payload: S) {
    for (label, win) in app.webview_windows() {
        if label == "topbar" || label.starts_with("topbar-mon-") {
            let _ = win.emit(event, payload.clone());
        }
    }
}

fn emit_to_dock<S: Serialize + Clone>(app: &tauri::AppHandle, event: &str, payload: S) {
    if let Some(win) = app.get_webview_window("dock") {
        let _ = win.emit(event, payload);
    }
}


static HOTKEY_RUNNING: AtomicBool = AtomicBool::new(false);
static HOTKEY_THREAD_ID: AtomicU32 = AtomicU32::new(0);
static SPOTLIGHT_HOTKEY_MOD: AtomicU32 = AtomicU32::new(MOD_ALT | MOD_NOREPEAT);
const WM_APP_RELOAD_HOTKEY: u32 = WM_APP + 1;
static FG_EVENT_DIRTY: AtomicBool = AtomicBool::new(true);
static MONITOR_WAKE: OnceLock<(Mutex<bool>, Condvar)> = OnceLock::new();

fn wake_monitor() {
    let pair = MONITOR_WAKE.get_or_init(|| (Mutex::new(false), Condvar::new()));
    if let Ok(mut woken) = pair.0.lock() {
        *woken = true;
        pair.1.notify_one();
    }
}

static LAST_WIN_STATE: OnceLock<Mutex<ActiveWindowState>> = OnceLock::new();
static IS_FULLSCREEN_SHARED: AtomicBool = AtomicBool::new(false);
static BOOT_INSTANT: OnceLock<Instant> = OnceLock::new();
static LAST_LOC_WAKE_MS: AtomicU64 = AtomicU64::new(0);

unsafe extern "system" fn fg_win_event_cb(
    _hook: HWINEVENTHOOK,
    event: u32,
    hwnd: HWND,
    id_object: i32,
    _id_child: i32,
    _event_thread: u32,
    _event_time: u32,
) {
    if id_object != 0 || hwnd.is_null() {
        return;
    }
    if event == EVENT_OBJECT_LOCATIONCHANGE {
        if hwnd != GetForegroundWindow() {
            return;
        }
        // Throttle rapid drag/resize location events to ~12Hz so they never cause a wake storm
        let now_ms = BOOT_INSTANT.get_or_init(Instant::now).elapsed().as_millis() as u64;
        let prev = LAST_LOC_WAKE_MS.load(Ordering::Relaxed);
        if now_ms.saturating_sub(prev) < 80 {
            return;
        }
        LAST_LOC_WAKE_MS.store(now_ms, Ordering::Relaxed);
    }
    FG_EVENT_DIRTY.store(true, Ordering::Release);
    wake_monitor();
}

/// Registers global Alt+Space hotkey and event-driven foreground/maximize WinEvent hooks on one message loop (0% idle CPU).
fn start_spotlight_hotkey(app: tauri::AppHandle) {
    if HOTKEY_RUNNING.swap(true, Ordering::SeqCst) {
        return;
    }
    thread::spawn(move || unsafe {
        const HOTKEY_ID: i32 = 0x5041;
        HOTKEY_THREAD_ID.store(GetCurrentThreadId(), Ordering::SeqCst);
        let init_mod = SPOTLIGHT_HOTKEY_MOD.load(Ordering::Relaxed);
        let mut hotkey_ok = if init_mod != 0 {
            RegisterHotKey(std::ptr::null_mut(), HOTKEY_ID, init_mod, VK_SPACE as u32) != 0
        } else {
            false
        };

        let flags = WINEVENT_OUTOFCONTEXT | WINEVENT_SKIPOWNPROCESS;
        let h_fg = SetWinEventHook(
            EVENT_SYSTEM_FOREGROUND,
            EVENT_SYSTEM_FOREGROUND,
            std::ptr::null_mut(),
            Some(fg_win_event_cb),
            0,
            0,
            flags,
        );
        let h_move = SetWinEventHook(
            EVENT_SYSTEM_MOVESIZEEND,
            EVENT_SYSTEM_MOVESIZEEND,
            std::ptr::null_mut(),
            Some(fg_win_event_cb),
            0,
            0,
            flags,
        );
        let h_loc = SetWinEventHook(
            EVENT_OBJECT_LOCATIONCHANGE,
            EVENT_OBJECT_LOCATIONCHANGE,
            std::ptr::null_mut(),
            Some(fg_win_event_cb),
            0,
            0,
            flags,
        );

        let mut msg: MSG = std::mem::zeroed();
        while GetMessageW(&mut msg, std::ptr::null_mut(), 0, 0) > 0 {
            if msg.message == WM_APP_RELOAD_HOTKEY {
                if hotkey_ok {
                    UnregisterHotKey(std::ptr::null_mut(), HOTKEY_ID);
                    hotkey_ok = false;
                }
                let new_mod = SPOTLIGHT_HOTKEY_MOD.load(Ordering::Relaxed);
                if new_mod != 0 {
                    hotkey_ok = RegisterHotKey(
                        std::ptr::null_mut(),
                        HOTKEY_ID,
                        new_mod,
                        VK_SPACE as u32,
                    ) != 0;
                }
                continue;
            }
            if hotkey_ok && msg.message == WM_HOTKEY && msg.wParam as i32 == HOTKEY_ID {
                shell::set_topbar_expanded_flag(true);
                if let Some(win) = app.get_webview_window("topbar") {
                    let _ = win.show();
                    let _ = win.set_focus();
                    let _ = win.emit("pavilion://open-spotlight", ());
                }
            }
            TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }

        if !h_fg.is_null() {
            UnhookWinEvent(h_fg);
        }
        if !h_move.is_null() {
            UnhookWinEvent(h_move);
        }
        if !h_loc.is_null() {
            UnhookWinEvent(h_loc);
        }
        if hotkey_ok {
            UnregisterHotKey(std::ptr::null_mut(), HOTKEY_ID);
        }
    });
}

fn start_system_monitor(app: tauri::AppHandle) {
    if MONITOR_RUNNING.swap(true, Ordering::SeqCst) {
        return;
    }

    // Thread 1 (Fast 0ms hot-path): foreground, active window controls, titlebar merge, fullscreen.
    // Isolated from COM/WinRT/icon extraction so window interactions never stall at startup or runtime.
    let app_fast = app.clone();
    thread::spawn(move || {
        let mut last_fg_hwnd: isize = 0;
        let mut is_fs = false;
        let mut fs_pending_since: Option<Instant> = None;
        let mut last_title = String::new();
    let mut last_icon_hwnd: isize = -1;
        let mut last_win_state: Option<ActiveWindowState> = None;
        let fallback_tick = Duration::from_millis(1200);
        let mut last_check = Instant::now() - fallback_tick;

        let pair = MONITOR_WAKE.get_or_init(|| (Mutex::new(false), Condvar::new()));

        while MONITOR_RUNNING.load(Ordering::Relaxed) {
            let fg_dirty = FG_EVENT_DIRTY.swap(false, Ordering::AcqRel);
            let now = Instant::now();
            let fallback_due = now.duration_since(last_check) >= fallback_tick;

            let fg_hwnd = unsafe { GetForegroundWindow() as isize };
            if fg_dirty || fallback_due || fg_hwnd != last_fg_hwnd || (fs_pending_since.is_some() && !is_fs) {
                last_check = now;
                last_fg_hwnd = fg_hwnd;

                let raw_is_fs = shell::is_foreground_fullscreen(
                    MONITOR_PHYS_X.load(Ordering::Relaxed),
                    MONITOR_PHYS_Y.load(Ordering::Relaxed),
                    MONITOR_PHYS_W.load(Ordering::Relaxed),
                    MONITOR_PHYS_H.load(Ordering::Relaxed),
                );
                // Debounce fullscreen entry (220ms) so transient 1-frame maximize rects never hide Top Bar briefly;
                // exiting fullscreen restores Top Bar immediately (0ms).
                if raw_is_fs {
                    let started = *fs_pending_since.get_or_insert(now);
                    if now.duration_since(started) >= Duration::from_millis(220) {
                        is_fs = true;
                    }
                } else {
                    fs_pending_since = None;
                    is_fs = false;
                }
                IS_FULLSCREEN_SHARED.store(is_fs, Ordering::Relaxed);
                shell::set_fullscreen_active(is_fs);
                shell::sync_secondary_fullscreen();

                let title = read_active_window_title();
                if title != last_title {
                    emit_to_topbars(&app_fast, "pavilion://active-window", &title);
                    last_title = title.clone();
                }
                if fg_hwnd != last_icon_hwnd {
                    let icon = if title == "Desktop" {
                        None
                    } else {
                        taskbar::active_window_icon_for_hwnd(fg_hwnd)
                    };
                    emit_to_topbars(&app_fast, "pavilion://active-window-icon", &icon);
                    last_icon_hwnd = fg_hwnd;
                }

                let (has_window, maximized, merged) = taskbar::sync_maximized_titlebar(
                    fg_hwnd,
                    is_fs,
                    MERGE_TITLEBAR_ENABLED.load(Ordering::Relaxed),
                    AUTOHIDE_TOPBAR_TABBED.load(Ordering::Relaxed),
                );
                let st = ActiveWindowState { has_window, maximized, merged };
                if let Ok(mut guard) = LAST_WIN_STATE
                    .get_or_init(|| Mutex::new(st))
                    .lock()
                {
                    *guard = st;
                }
                if last_win_state != Some(st) {
                    emit_to_topbars(&app_fast, "pavilion://active-window-state", st);
                    last_win_state = Some(st);
                }
            }

            let base_wait = fallback_tick.saturating_sub(last_check.elapsed());
            let wait_dur = if fs_pending_since.is_some() && !is_fs {
                base_wait.min(Duration::from_millis(120))
            } else {
                base_wait
            };
            if let Ok(mut woken) = pair.0.lock() {
                if !*woken && !FG_EVENT_DIRTY.load(Ordering::Acquire) {
                    let (guard, _) = pair.1.wait_timeout(woken, wait_dur).unwrap_or_else(|e| e.into_inner());
                    woken = guard;
                }
                *woken = false;
            }
        }
    });

    // Thread 2 (Background telemetry & Dock): network, Dock icons, WASAPI audio, WinRT media, stale-state cleanup.
    thread::spawn(move || {
        let mut tick: u64 = 0;
        let mut last_net: Option<NetworkStats> = None;
        let mut last_taskbar_fp: Option<u64> = None;
        let mut last_status: Option<system_status::SystemStatus> = None;
        let mut last_media: Option<Option<media::MediaInfo>> = None;
        let mut was_dock_visible = shell::is_dock_visible();
        let mut keep_awake_applied = false;
        let mut low_battery_mode = false;

        while MONITOR_RUNNING.load(Ordering::Relaxed) {
            system_status::sync_keep_awake_on_thread(&mut keep_awake_applied);
            let is_fs = IS_FULLSCREEN_SHARED.load(Ordering::Relaxed);

            // Refresh Wi-Fi via native wlanapi.dll every 10s & free idle sysinfo table
            if tick % 10 == 0 {
                system_status::refresh_wifi_async();
                system_status::drop_idle_system_monitor();
            }

            // Detect resolution / DPI / primary monitor geometry changes every 2s and re-layout overlays live
            if tick > 0 && tick % 2 == 0 {
                if let Ok(Some(mon)) = app.primary_monitor() {
                    let mx = mon.position().x;
                    let my = mon.position().y;
                    let mw = mon.size().width as i32;
                    let mh = mon.size().height as i32;
                    let mscale = mon.scale_factor();
                    let mscale_milli = (mscale * 1000.0).round() as i32;

                    if mx != MONITOR_PHYS_X.load(Ordering::Relaxed)
                        || my != MONITOR_PHYS_Y.load(Ordering::Relaxed)
                        || mw != MONITOR_PHYS_W.load(Ordering::Relaxed)
                        || mh != MONITOR_PHYS_H.load(Ordering::Relaxed)
                        || mscale_milli != MONITOR_SCALE_MILLI.load(Ordering::Relaxed)
                    {
                        MONITOR_PHYS_X.store(mx, Ordering::Relaxed);
                        MONITOR_PHYS_Y.store(my, Ordering::Relaxed);
                        MONITOR_PHYS_W.store(mw, Ordering::Relaxed);
                        MONITOR_PHYS_H.store(mh, Ordering::Relaxed);
                        MONITOR_SCALE_MILLI.store(mscale_milli, Ordering::Relaxed);

                        let screen_w = mw as f64 / mscale;
                        let dock_window_w = (screen_w - 32.0).clamp(600.0, 1600.0);
                        let top_phys_h = ((TOPBAR_HEIGHT * mscale).round() as i32).max(1);
                        let dock_phys_w = ((dock_window_w * mscale).round() as i32).max(1);
                        let dock_phys_h = ((DOCK_WINDOW_HEIGHT * mscale).round() as i32).max(1);
                        let dock_reserved_phys = if shell::is_autohide_dock() {
                            0
                        } else {
                            ((DOCK_RESERVED_HEIGHT * mscale).round() as i32).max(1)
                        };
                        let work_bottom_phys = if shell::is_native_taskbar_hidden() {
                            my + mh
                        } else {
                            work_area().map(|(_, _, _, b)| b).unwrap_or(my + mh)
                        };
                        let dock_x_phys = mx + ((mw - dock_phys_w) / 2).max(0);
                        let dock_y_phys = (work_bottom_phys - dock_phys_h).max(my);
                        let pill_h_phys = ((DOCK_PILL_HEIGHT * mscale).round() as i32).max(1);
                        let margin_phys = ((DOCK_BOTTOM_MARGIN * mscale).round() as i32).max(1);
                        let pill_bottom = dock_y_phys + dock_phys_h - margin_phys;
                        let pill_top = pill_bottom - pill_h_phys;

                        shell::relayout_primary_overlays(
                            mx,
                            my,
                            mw,
                            mh,
                            top_phys_h,
                            dock_x_phys,
                            dock_y_phys,
                            dock_phys_w,
                            dock_phys_h,
                            dock_reserved_phys,
                            pill_top,
                            pill_bottom,
                        );
                    }
                }
            }

            // Prune dead/externally-restored HWNDs from SAVED_WINDOWS & TUCKED_HWNDS every 30s
            if tick > 0 && tick % 30 == 0 {
                taskbar::prune_stale_windows();
            }

            // Trim unused Rust working-set pages after startup settles (~6s) and every 60s
            if tick == 6 || (tick > 0 && tick % 60 == 0) {
                trim_working_set();
            }

            // Network every 1s; Dock EnumWindows throttled to 4s while auto-hidden (instant on reveal)
            if !is_fs {
                let net_state = app.state::<Mutex<NetworkState>>();
                let stats = sample_network_stats(&net_state);
                if last_net != Some(stats) {
                    emit_to_topbars(&app, "pavilion://network", stats);
                    last_net = Some(stats);
                }

                let dock_vis = shell::is_dock_visible();
                let dock_just_shown = dock_vis && !was_dock_visible;
                was_dock_visible = dock_vis;

                if dock_vis || dock_just_shown || tick % 4 == 0 {
                    let items = taskbar::list_taskbar_items();
                    let fp = taskbar::compute_fingerprint(&items);
                    if last_taskbar_fp != Some(fp) {
                        sync_dock_pill_width(items.len());
                        emit_to_dock(&app, "pavilion://taskbar", &items);
                        last_taskbar_fp = Some(fp);
                    }
                }
            }

            // System status + WinRT Media staggered to every 2s
            if !is_fs && tick % 2 == 0 {
                let status = system_status::read_system_status();
                low_battery_mode = !status.battery_charging && matches!(status.battery_percent, Some(p) if p <= 20);
                if last_status.as_ref() != Some(&status) {
                    emit_to_topbars(&app, "pavilion://system-status", &status);
                    last_status = Some(status);
                }

                let current_media = media::read_media_info();
                if last_media.as_ref() != Some(&current_media) {
                    emit_to_topbars(&app, "pavilion://media", &current_media);
                    last_media = Some(current_media);
                }
            }

            tick = tick.wrapping_add(1);
            thread::sleep(if low_battery_mode { MONITOR_TICK * 2 } else { MONITOR_TICK });
        }
        system_status::clear_keep_awake_on_thread(&mut keep_awake_applied);
    });
}

#[tauri::command]
fn network_stats(state: tauri::State<'_, Mutex<NetworkState>>) -> NetworkStats {
    sample_network_stats(&state)
}

#[tauri::command]
fn active_window() -> String {
    read_active_window_title()
}

#[tauri::command]
fn active_window_icon() -> Option<String> {
    let hwnd = unsafe { GetForegroundWindow() } as isize;
    if hwnd == 0 || read_active_window_title() == "Desktop" {
        return None;
    }
    taskbar::active_window_icon_for_hwnd(hwnd)
}

#[tauri::command]
fn active_window_state() -> ActiveWindowState {
    if let Some(lock) = LAST_WIN_STATE.get() {
        if let Ok(guard) = lock.lock() {
            return *guard;
        }
    }
    let fg_hwnd = unsafe { GetForegroundWindow() as isize };
    let is_fs = IS_FULLSCREEN_SHARED.load(Ordering::Relaxed);
    let (has_window, maximized, merged) = taskbar::sync_maximized_titlebar(
        fg_hwnd,
        is_fs,
        MERGE_TITLEBAR_ENABLED.load(Ordering::Relaxed),
        AUTOHIDE_TOPBAR_TABBED.load(Ordering::Relaxed),
    );
    ActiveWindowState { has_window, maximized, merged }
}

#[tauri::command]
fn dock_visible() -> bool {
    shell::is_dock_visible()
}

#[tauri::command]
fn get_autohide_dock() -> bool {
    shell::is_autohide_dock()
}

#[tauri::command]
fn set_autohide_dock(enabled: bool) -> bool {
    shell::set_autohide_dock(enabled);
    enabled
}

#[tauri::command]
fn set_topbar_expanded(window: tauri::WebviewWindow, expanded: bool) {
    let hwnd = window.hwnd().map(|h| h.0 as isize).unwrap_or(0);
    let scale = window
        .scale_factor()
        .unwrap_or_else(|_| MONITOR_SCALE_MILLI.load(Ordering::Relaxed) as f64 / 1000.0);
    let h = if expanded {
        TOPBAR_EXPANDED_HEIGHT
    } else {
        TOPBAR_HEIGHT
    };
    if window.label() == "topbar" {
        shell::set_topbar_expanded_flag(expanded);
    }
    shell::set_topbar_height_for_hwnd(hwnd, ((h * scale).round() as i32).max(1));
}

#[tauri::command]
fn set_dock_menu_open(open: bool) {
    shell::set_dock_menu_open(open);
}

#[tauri::command]
async fn get_system_status() -> system_status::SystemStatus {
    tauri::async_runtime::spawn_blocking(system_status::read_system_status)
        .await
        .unwrap_or_else(|_| system_status::read_system_status())
}

#[tauri::command]
async fn get_system_monitor() -> system_status::SystemMonitorStats {
    tauri::async_runtime::spawn_blocking(system_status::read_system_monitor)
        .await
        .unwrap_or_else(|_| system_status::read_system_monitor())
}

#[tauri::command]
async fn get_media_info() -> Option<media::MediaInfo> {
    tauri::async_runtime::spawn_blocking(media::read_media_info)
        .await
        .ok()
        .flatten()
}

#[tauri::command]
async fn media_control(
    app: tauri::AppHandle,
    action: String,
) -> Result<Option<media::MediaInfo>, String> {
    let updated = tauri::async_runtime::spawn_blocking(move || media::media_control(&action))
        .await
        .map_err(|e| e.to_string())??;
    emit_to_topbars(&app, "pavilion://media", &updated);
    Ok(updated)
}

#[tauri::command]
async fn toggle_mute(app: tauri::AppHandle) -> Result<system_status::SystemStatus, String> {
    let updated = tauri::async_runtime::spawn_blocking(system_status::toggle_mute)
        .await
        .map_err(|e| e.to_string())??;
    emit_to_topbars(&app, "pavilion://system-status", &updated);
    Ok(updated)
}

#[tauri::command]
async fn set_volume(
    app: tauri::AppHandle,
    percent: u8,
) -> Result<system_status::SystemStatus, String> {
    let updated = tauri::async_runtime::spawn_blocking(move || system_status::set_volume(percent))
        .await
        .map_err(|e| e.to_string())??;
    emit_to_topbars(&app, "pavilion://system-status", &updated);
    Ok(updated)
}

#[tauri::command]
fn get_autostart() -> bool {
    system_status::is_autostart_enabled()
}

#[tauri::command]
async fn set_autostart(enabled: bool) -> Result<bool, String> {
    tauri::async_runtime::spawn_blocking(move || system_status::set_autostart_enabled(enabled))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn close_window(hwnd: isize) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || shell::close_window(hwnd))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn taskbar_items() -> Vec<taskbar::TaskbarItem> {
    tauri::async_runtime::spawn_blocking(|| {
        let items = taskbar::list_taskbar_items();
        sync_dock_pill_width(items.len());
        items
    })
    .await
    .unwrap_or_default()
}

#[tauri::command]
async fn activate_taskbar_item(
    target: String,
    hwnd: Option<isize>,
    icon_x: Option<i32>,
    icon_y: Option<i32>,
) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        taskbar::activate_item(&target, hwnd, icon_x, icon_y).map(str::to_string)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
fn running_apps() -> Vec<String> {
    Vec::new()
}

#[tauri::command]
async fn launch_dock_app(id: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || shell::launch_dock_app(&id))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn get_tray_items() -> Vec<tray::TrayItem> {
    tauri::async_runtime::spawn_blocking(tray::list_tray_items)
        .await
        .unwrap_or_default()
}

#[tauri::command]
async fn activate_tray_item(pid: u32, exe_path: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || tray::activate_tray_item(pid, &exe_path))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn quit_tray_item(pid: u32) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || tray::quit_tray_item(pid))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn open_native_tray() {
    let _ = tauri::async_runtime::spawn_blocking(tray::open_native_tray).await;
}

#[tauri::command]
async fn toggle_mic_mute(app: tauri::AppHandle) -> Result<system_status::SystemStatus, String> {
    let status = tauri::async_runtime::spawn_blocking(system_status::toggle_mic_mute)
        .await
        .map_err(|e| e.to_string())??;
    emit_to_topbars(&app, "pavilion://system-status", &status);
    Ok(status)
}

#[tauri::command]
async fn get_brightness() -> Option<u8> {
    tauri::async_runtime::spawn_blocking(system_status::get_brightness)
        .await
        .ok()
        .flatten()
}

#[tauri::command]
async fn set_brightness(percent: u8) {
    let _ = tauri::async_runtime::spawn_blocking(move || system_status::set_brightness(percent)).await;
}

#[tauri::command]
async fn open_notifications() {
    let _ = tauri::async_runtime::spawn_blocking(shell::open_notifications).await;
}

#[tauri::command]
async fn open_clipboard_history() {
    let _ = tauri::async_runtime::spawn_blocking(shell::open_clipboard_history).await;
}

#[tauri::command]
async fn snap_active_window(mode: String) {
    let _ = tauri::async_runtime::spawn_blocking(move || shell::snap_active_window(&mode)).await;
}

#[tauri::command]
async fn spotlight_apps(query: String) -> Vec<shell::SpotlightApp> {
    tauri::async_runtime::spawn_blocking(move || shell::search_spotlight_apps(&query))
        .await
        .unwrap_or_default()
}

#[tauri::command]
async fn launch_path(path: String) {
    let _ = tauri::async_runtime::spawn_blocking(move || shell::launch_file_path(&path)).await;
}




#[tauri::command]
fn get_windows_accent_color() -> Option<String> {
    system_status::get_windows_accent_color()
}

#[tauri::command]
fn get_app_version() -> String {
    env!("CARGO_PKG_VERSION").to_string()
}

#[tauri::command]
async fn open_external_url(url: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || shell::open_external_url(&url))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn window_control_active(action: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || taskbar::control_active_window(&action))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
fn set_spotlight_hotkey(combo: String) {
    let new_mod: u32 = match combo.as_str() {
        "ctrl+space" => MOD_CONTROL | MOD_NOREPEAT,
        "ctrl+alt+space" => MOD_CONTROL | MOD_ALT | MOD_NOREPEAT,
        "off" => 0,
        _ => MOD_ALT | MOD_NOREPEAT,
    };
    SPOTLIGHT_HOTKEY_MOD.store(new_mod, Ordering::SeqCst);
    let tid = HOTKEY_THREAD_ID.load(Ordering::SeqCst);
    if tid != 0 {
        unsafe {
            PostThreadMessageW(tid, WM_APP_RELOAD_HOTKEY, 0, 0);
        }
    }
}

#[tauri::command]
fn set_titlebar_excluded_apps(apps: Vec<String>) {
    taskbar::set_excluded_titlebar_apps(apps);
}

#[tauri::command]
fn set_custom_titlebar_tuck_config(enabled: bool, apps: Vec<String>, height_px: i32) {
    taskbar::set_custom_tuck_config(enabled, apps, height_px);
}

#[tauri::command]
fn set_merge_titlebar_enabled(enabled: bool) -> bool {
    MERGE_TITLEBAR_ENABLED.store(enabled, Ordering::Relaxed);
    if !enabled {
        taskbar::restore_all_merged_titlebars();
    }
    enabled
}

#[tauri::command]
fn set_autohide_topbar_tabbed(enabled: bool) -> bool {
    AUTOHIDE_TOPBAR_TABBED.store(enabled, Ordering::Relaxed);
    if !enabled {
        shell::set_topbar_tabbed_hide(false);
    }
    enabled
}

#[tauri::command]
async fn list_app_audio_sessions() -> Vec<system_status::AppAudioSession> {
    tauri::async_runtime::spawn_blocking(system_status::list_app_audio_sessions)
        .await
        .unwrap_or_default()
}

#[tauri::command]
async fn set_app_audio_volume(pid: u32, percent: u8) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || system_status::set_app_audio_volume(pid, percent))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn toggle_app_audio_mute(pid: u32) -> Result<bool, String> {
    tauri::async_runtime::spawn_blocking(move || system_status::toggle_app_audio_mute(pid))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
fn get_keep_awake() -> bool {
    system_status::get_keep_awake()
}

#[tauri::command]
fn set_keep_awake(enabled: bool) -> bool {
    system_status::set_keep_awake(enabled)
}

#[tauri::command]
async fn trim_memory_now() {
    let _ = tauri::async_runtime::spawn_blocking(|| {
        system_status::drop_idle_system_monitor();
        trim_working_set();
    })
    .await;
}

#[tauri::command]
async fn clean_system_ram() -> system_status::RamCleanResult {
    tauri::async_runtime::spawn_blocking(system_status::clean_system_ram)
        .await
        .unwrap_or_else(|_| system_status::clean_system_ram())
}

#[tauri::command]
fn get_genie_enabled() -> bool {
    genie::is_genie_enabled()
}

#[tauri::command]
fn set_genie_enabled(enabled: bool) -> bool {
    genie::set_genie_enabled(enabled);
    enabled
}

#[tauri::command]
fn set_genie_duration_ms(ms: u32) -> u32 {
    genie::set_genie_duration_ms(ms)
}

#[tauri::command]
fn get_taskbar_hidden() -> bool {
    shell::is_native_taskbar_hidden()
}

#[tauri::command]
fn set_taskbar_hidden(hidden: bool) -> bool {
    shell::set_native_taskbar_hidden(hidden)
}

#[tauri::command]
fn set_dock_show_delay_ms(ms: u32) -> u32 {
    shell::set_dock_show_delay_ms(ms)
}

#[tauri::command]
fn set_dock_hide_delay_ms(ms: u32) -> u32 {
    shell::set_dock_hide_delay_ms(ms)
}

#[tauri::command]
fn set_animation_fps(fps: u32) -> u32 {
    genie::set_animation_fps(fps)
}

#[tauri::command]
fn set_dock_trigger_mode(mode: u32) -> u32 {
    shell::set_dock_trigger_mode(mode)
}

#[tauri::command]
fn set_dock_follow_cursor(enabled: bool) -> bool {
    shell::set_dock_follow_cursor(enabled)
}

#[tauri::command]
async fn export_pavilion_backup(
    dir_path: String,
    timestamp_label: String,
    payload_json: String,
) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let trimmed_dir = dir_path.trim();
        let target_dir = if trimmed_dir.is_empty() {
            let profile = std::env::var("USERPROFILE").unwrap_or_else(|_| ".".to_string());
            std::path::PathBuf::from(profile)
                .join("Documents")
                .join("Pavilion Backups")
        } else {
            std::path::PathBuf::from(trimmed_dir)
        };
        std::fs::create_dir_all(&target_dir)
            .map_err(|e| format!("Failed to create backup directory: {e}"))?;

        let safe_ts: String = timestamp_label
            .chars()
            .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
            .take(32)
            .collect();
        let stamp = if safe_ts.is_empty() {
            "snapshot".to_string()
        } else {
            safe_ts
        };

        let moodboards_raw = moodboard::load_boards().unwrap_or_else(|| "{}".to_string());
        let frontend_val: serde_json::Value =
            serde_json::from_str(&payload_json).unwrap_or(serde_json::Value::Null);
        let moodboards_val: serde_json::Value =
            serde_json::from_str(&moodboards_raw).unwrap_or(serde_json::Value::Null);

        let bundle = serde_json::json!({
            "schema": "pavilion-backup.v1",
            "exportedAt": stamp,
            "frontend": frontend_val,
            "moodboards": moodboards_val
        });
        let pretty = serde_json::to_string_pretty(&bundle)
            .map_err(|e| format!("Failed to serialize backup: {e}"))?;

        let file_name = format!("pavilion-backup-{stamp}.json");
        let file_path = target_dir.join(&file_name);
        let tmp_path = target_dir.join(format!("{file_name}.tmp"));
        std::fs::write(&tmp_path, pretty.as_bytes())
            .map_err(|e| format!("Failed to write backup: {e}"))?;
        std::fs::rename(&tmp_path, &file_path)
            .map_err(|e| format!("Failed to finalize backup: {e}"))?;

        // Keep a rolling latest copy as well
        let latest_path = target_dir.join("pavilion-backup-latest.json");
        let _ = std::fs::write(&latest_path, pretty.as_bytes());

        // Prune old timestamped snapshots (keep 15 newest)
        if let Ok(entries) = std::fs::read_dir(&target_dir) {
            let mut snaps: Vec<(std::time::SystemTime, std::path::PathBuf)> = entries
                .flatten()
                .filter_map(|e| {
                    let name = e.file_name().to_string_lossy().to_string();
                    if name.starts_with("pavilion-backup-")
                        && name.ends_with(".json")
                        && name != "pavilion-backup-latest.json"
                    {
                        let m = e.metadata().ok()?.modified().ok()?;
                        Some((m, e.path()))
                    } else {
                        None
                    }
                })
                .collect();
            snaps.sort_by(|a, b| b.0.cmp(&a.0));
            for (_, old_path) in snaps.into_iter().skip(15) {
                let _ = std::fs::remove_file(old_path);
            }
        }

        Ok(file_path.to_string_lossy().to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn get_audio_outputs() -> Vec<system_status::AudioOutputDevice> {
    tauri::async_runtime::spawn_blocking(system_status::list_audio_outputs)
        .await
        .unwrap_or_default()
}

#[tauri::command]
async fn set_audio_output(device_id: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || system_status::set_default_audio_output(&device_id))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn get_start_menu_apps() -> Vec<shell::SpotlightApp> {
    tauri::async_runtime::spawn_blocking(shell::get_all_start_menu_apps)
        .await
        .unwrap_or_default()
}

#[tauri::command]
async fn get_path_icons(paths: Vec<String>) -> std::collections::HashMap<String, Option<String>> {
    tauri::async_runtime::spawn_blocking(move || {
        let mut out = std::collections::HashMap::with_capacity(paths.len());
        for path in paths {
            if path.trim().is_empty() {
                continue;
            }
            let icon = taskbar::extract_icon_for_path(&path);
            out.insert(path, icon);
        }
        out
    })
    .await
    .unwrap_or_default()
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct DisplayInfo {
    id: usize,
    name: String,
    width: u32,
    height: u32,
    x: i32,
    y: i32,
    scale_factor: f64,
    is_primary: bool,
    refresh_hz: u32,
    available_hz: Vec<u32>,
    orientation: u32,
}

fn query_monitor_display_details(dev_name: &str, cur_w: u32, cur_h: u32) -> (u32, Vec<u32>, u32) {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::Graphics::Gdi::{EnumDisplaySettingsW, DEVMODEW, ENUM_CURRENT_SETTINGS};
    unsafe {
        let mut dm: DEVMODEW = std::mem::zeroed();
        dm.dmSize = std::mem::size_of::<DEVMODEW>() as u16;
        let wide: Vec<u16> = OsStr::new(dev_name).encode_wide().chain(std::iter::once(0)).collect();
        let ok = EnumDisplaySettingsW(wide.as_ptr(), ENUM_CURRENT_SETTINGS, &mut dm);
        let (cur_hz, cur_orient, target_w, target_h) = if ok != 0 {
            let hz = if dm.dmDisplayFrequency >= 30 && dm.dmDisplayFrequency <= 360 {
                dm.dmDisplayFrequency
            } else {
                60
            };
            let orient = dm.Anonymous1.Anonymous2.dmDisplayOrientation;
            (hz, orient, dm.dmPelsWidth.max(cur_w), dm.dmPelsHeight.max(cur_h))
        } else {
            (60, 0, cur_w, cur_h)
        };

        let mut hz_list: Vec<u32> = Vec::new();
        let mut mode_idx: u32 = 0;
        loop {
            let mut m: DEVMODEW = std::mem::zeroed();
            m.dmSize = std::mem::size_of::<DEVMODEW>() as u16;
            if EnumDisplaySettingsW(wide.as_ptr(), mode_idx, &mut m) == 0 {
                break;
            }
            mode_idx += 1;
            if mode_idx > 2048 {
                break;
            }
            if m.dmPelsWidth == target_w
                && m.dmPelsHeight == target_h
                && m.dmDisplayFrequency >= 30
                && m.dmDisplayFrequency <= 360
                && !hz_list.contains(&m.dmDisplayFrequency)
            {
                hz_list.push(m.dmDisplayFrequency);
            }
        }
        if !hz_list.contains(&cur_hz) {
            hz_list.push(cur_hz);
        }
        hz_list.sort_by(|a, b| b.cmp(a));
        (cur_hz, hz_list, cur_orient)
    }
}

#[tauri::command]
fn set_display_refresh_rate(device_name: String, hz: u32) -> Result<(), String> {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::Graphics::Gdi::{
        ChangeDisplaySettingsExW, EnumDisplaySettingsW, CDS_UPDATEREGISTRY, DEVMODEW,
        DISP_CHANGE_SUCCESSFUL, DM_DISPLAYFREQUENCY, ENUM_CURRENT_SETTINGS,
    };
    let clamped = hz.clamp(30, 360);
    unsafe {
        let mut dm: DEVMODEW = std::mem::zeroed();
        dm.dmSize = std::mem::size_of::<DEVMODEW>() as u16;
        let wide: Vec<u16> = OsStr::new(&device_name).encode_wide().chain(std::iter::once(0)).collect();
        if EnumDisplaySettingsW(wide.as_ptr(), ENUM_CURRENT_SETTINGS, &mut dm) == 0 {
            return Err("Failed to query display settings".to_string());
        }
        dm.dmDisplayFrequency = clamped;
        dm.dmFields = DM_DISPLAYFREQUENCY;
        let res = ChangeDisplaySettingsExW(
            wide.as_ptr(),
            &dm,
            std::ptr::null_mut(),
            CDS_UPDATEREGISTRY,
            std::ptr::null(),
        );
        if res == DISP_CHANGE_SUCCESSFUL {
            Ok(())
        } else {
            Err(format!("Display change failed (code {res})"))
        }
    }
}

#[tauri::command]
fn set_display_orientation(device_name: String, orientation: u32) -> Result<(), String> {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::Graphics::Gdi::{
        ChangeDisplaySettingsExW, EnumDisplaySettingsW, CDS_UPDATEREGISTRY, DEVMODEW,
        DISP_CHANGE_SUCCESSFUL, DM_DISPLAYORIENTATION, DM_PELSHEIGHT, DM_PELSWIDTH,
        ENUM_CURRENT_SETTINGS,
    };
    if orientation > 3 {
        return Err("Invalid orientation".to_string());
    }
    unsafe {
        let mut dm: DEVMODEW = std::mem::zeroed();
        dm.dmSize = std::mem::size_of::<DEVMODEW>() as u16;
        let wide: Vec<u16> = OsStr::new(&device_name).encode_wide().chain(std::iter::once(0)).collect();
        if EnumDisplaySettingsW(wide.as_ptr(), ENUM_CURRENT_SETTINGS, &mut dm) == 0 {
            return Err("Failed to query display settings".to_string());
        }
        let cur_orient = dm.Anonymous1.Anonymous2.dmDisplayOrientation;
        if (cur_orient % 2) != (orientation % 2) {
            std::mem::swap(&mut dm.dmPelsWidth, &mut dm.dmPelsHeight);
        }
        dm.Anonymous1.Anonymous2.dmDisplayOrientation = orientation;
        dm.dmFields = DM_DISPLAYORIENTATION | DM_PELSWIDTH | DM_PELSHEIGHT;
        let res = ChangeDisplaySettingsExW(
            wide.as_ptr(),
            &dm,
            std::ptr::null_mut(),
            CDS_UPDATEREGISTRY,
            std::ptr::null(),
        );
        if res == DISP_CHANGE_SUCCESSFUL {
            Ok(())
        } else {
            Err(format!("Orientation change failed (code {res})"))
        }
    }
}

#[tauri::command]
fn identify_displays(app: tauri::AppHandle) {
    let Ok(monitors) = app.available_monitors() else {
        return;
    };
    let rects: Vec<(usize, i32, i32, i32, i32)> = monitors
        .into_iter()
        .enumerate()
        .map(|(i, m)| {
            let p = m.position();
            let s = m.size();
            (i + 1, p.x, p.y, s.width as i32, s.height as i32)
        })
        .collect();
    std::thread::spawn(move || {
        use std::ffi::OsStr;
        use std::os::windows::ffi::OsStrExt;
        use windows_sys::Win32::Foundation::{HWND, RECT};
        use windows_sys::Win32::Graphics::Gdi::{
            CreateFontW, CreateRoundRectRgn, CreateSolidBrush, DeleteObject, DrawTextW, FillRect,
            GetDC, ReleaseDC, SelectObject, SetBkMode, SetTextColor, SetWindowRgn, DT_CENTER,
            DT_SINGLELINE, DT_VCENTER, TRANSPARENT,
        };
        use windows_sys::Win32::UI::WindowsAndMessaging::{
            CreateWindowExW, DestroyWindow, ShowWindow, SW_SHOWNOACTIVATE, WS_EX_NOACTIVATE,
            WS_EX_TOOLWINDOW, WS_EX_TOPMOST, WS_POPUP,
        };
        let cls: Vec<u16> = OsStr::new("STATIC").encode_wide().chain(std::iter::once(0)).collect();
        let mut hwnds: Vec<HWND> = Vec::new();
        let badge_w = 136;
        let badge_h = 110;
        unsafe {
            for (num, mx, my, _mw, mh) in rects {
                let bx = mx + 36;
                let by = my + mh - badge_h - 68;
                let hwnd = CreateWindowExW(
                    WS_EX_TOPMOST | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE,
                    cls.as_ptr(),
                    std::ptr::null(),
                    WS_POPUP,
                    bx,
                    by,
                    badge_w,
                    badge_h,
                    std::ptr::null_mut(),
                    std::ptr::null_mut(),
                    std::ptr::null_mut(),
                    std::ptr::null(),
                );
                if hwnd.is_null() {
                    continue;
                }
                let rgn = CreateRoundRectRgn(0, 0, badge_w, badge_h, 24, 24);
                if !rgn.is_null() {
                    SetWindowRgn(hwnd, rgn, 1);
                }
                ShowWindow(hwnd, SW_SHOWNOACTIVATE);
                let hdc = GetDC(hwnd);
                if !hdc.is_null() {
                    let rc = RECT { left: 0, top: 0, right: badge_w, bottom: badge_h };
                    let bg = CreateSolidBrush(0x0024_1A16);
                    FillRect(hdc, &rc, bg);
                    DeleteObject(bg as _);
                    let font_name: Vec<u16> = OsStr::new("Segoe UI").encode_wide().chain(std::iter::once(0)).collect();
                    let font = CreateFontW(
                        58, 0, 0, 0, 700, 0, 0, 0, 0, 0, 0, 5, 0, font_name.as_ptr(),
                    );
                    let old_font = SelectObject(hdc, font as _);
                    SetBkMode(hdc, TRANSPARENT as i32);
                    SetTextColor(hdc, 0x00FF_FFFF);
                    let mut label: Vec<u16> = OsStr::new(&num.to_string()).encode_wide().collect();
                    let mut trc = rc;
                    DrawTextW(hdc, label.as_mut_ptr(), label.len() as i32, &mut trc, DT_CENTER | DT_VCENTER | DT_SINGLELINE);
                    SelectObject(hdc, old_font);
                    DeleteObject(font as _);
                    ReleaseDC(hwnd, hdc);
                }
                hwnds.push(hwnd);
            }
            std::thread::sleep(std::time::Duration::from_millis(1800));
            for h in hwnds {
                DestroyWindow(h);
            }
        }
    });
}

#[tauri::command]
fn get_displays(app: tauri::AppHandle) -> Vec<DisplayInfo> {
    let primary = app.primary_monitor().ok().flatten().map(|m| (m.position().x, m.position().y, m.size().width, m.size().height));
    let Ok(monitors) = app.available_monitors() else {
        return Vec::new();
    };
    monitors
        .into_iter()
        .enumerate()
        .map(|(i, m)| {
            let pos = m.position();
            let sz = m.size();
            let is_primary = primary
                .map(|(px, py, pw, ph)| px == pos.x && py == pos.y && pw == sz.width && ph == sz.height)
                .unwrap_or(i == 0);
            let name = m
                .name()
                .cloned()
                .filter(|n| !n.trim().is_empty())
                .unwrap_or_else(|| format!("Display {}", i + 1));
            let (refresh_hz, available_hz, orientation) =
                query_monitor_display_details(&name, sz.width, sz.height);
            DisplayInfo {
                id: i + 1,
                name,
                width: sz.width,
                height: sz.height,
                x: pos.x,
                y: pos.y,
                scale_factor: m.scale_factor(),
                is_primary,
                refresh_hz,
                available_hz,
                orientation,
            }
        })
        .collect()
}

#[tauri::command]
async fn get_start_menu_profile() -> shell::StartMenuProfile {
    tauri::async_runtime::spawn_blocking(shell::get_start_menu_profile)
        .await
        .unwrap_or_else(|_| shell::StartMenuProfile {
            username: "User".to_string(),
            recent: Vec::new(),
        })
}

#[tauri::command]
async fn open_user_folder(kind: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || shell::open_user_folder(&kind))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn power_action(action: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || shell::power_action(&action))
        .await
        .map_err(|e| e.to_string())?
}

static START_MENU_OPEN_AT_MS: AtomicU64 = AtomicU64::new(0);

fn now_epoch_ms() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

#[tauri::command]
async fn open_start_menu_window(app: tauri::AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("start-menu") {
        let is_vis = win.is_visible().unwrap_or(false);
        if is_vis {
            shell::set_start_menu_open(false);
            let _ = win.hide();
            trim_working_set();
        } else {
            START_MENU_OPEN_AT_MS.store(now_epoch_ms(), Ordering::SeqCst);
            shell::set_start_menu_open(true);
            let _ = win.center();
            let _ = win.unminimize();
            crate::shell::dismiss_native_start_menu();
            let _ = win.set_always_on_top(true);
            let _ = win.show();
            let _ = win.set_focus();
            if let Ok(hwnd) = win.hwnd() {
                crate::taskbar::force_foreground_hwnd(hwnd.0 as isize);
            }
        }
        return Ok(());
    }

    START_MENU_OPEN_AT_MS.store(now_epoch_ms(), Ordering::SeqCst);
    shell::set_start_menu_open(true);
    let win = WebviewWindowBuilder::new(&app, "start-menu", WebviewUrl::App("pages/start-menu.html".into()))
        .title("Start Menu - Pavilion")
        .inner_size(1020.0, 660.0)
        .min_inner_size(860.0, 560.0)
        .resizable(false)
        .maximizable(false)
        .minimizable(false)
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .center()
        .additional_browser_args(WEBVIEW_BROWSER_ARGS)
        .build()
        .map_err(|e| e.to_string())?;
    crate::shell::dismiss_native_start_menu();
    let _ = win.show();
    let _ = win.set_focus();
    if let Ok(hwnd) = win.hwnd() {
        crate::taskbar::force_foreground_hwnd(hwnd.0 as isize);
    }
    Ok(())
}

#[tauri::command]
fn hide_start_menu_window(app: tauri::AppHandle) {
    let opened_at = START_MENU_OPEN_AT_MS.load(Ordering::SeqCst);
    if now_epoch_ms().saturating_sub(opened_at) < 250 {
        return;
    }
    if let Some(win) = app.get_webview_window("start-menu") {
        shell::set_start_menu_open(false);
        let _ = win.hide();
        trim_working_set();
    }
}

pub(crate) fn toggle_start_menu_from_hook(app: tauri::AppHandle) {
    tauri::async_runtime::spawn(async move {
        let _ = open_start_menu_window(app).await;
    });
}

#[tauri::command]
fn set_win_key_hook_enabled(enabled: bool) {
    shell::set_win_key_hook_enabled(enabled);
}

#[tauri::command]
async fn open_settings_window(app: tauri::AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("settings") {
        let _ = win.unminimize();
        let _ = win.show();
        let _ = win.set_focus();
        return Ok(());
    }

    let win = WebviewWindowBuilder::new(&app, "settings", WebviewUrl::App("pages/settings.html".into()))
        .title("Pavilion Settings")
        .inner_size(940.0, 640.0)
        .min_inner_size(780.0, 520.0)
        .resizable(true)
        .maximizable(true)
        .center()
        .decorations(true)
        .additional_browser_args(WEBVIEW_BROWSER_ARGS)
        .build()
        .map_err(|e| e.to_string())?;
    let _ = win.show();
    let _ = win.set_focus();
    Ok(())
}


#[tauri::command]
async fn open_moodboard_window(app: tauri::AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("moodboard") {
        let _ = win.unminimize();
        let _ = win.show();
        let _ = win.set_focus();
        return Ok(());
    }

    let win = WebviewWindowBuilder::new(&app, "moodboard", WebviewUrl::App("pages/moodboard.html".into()))
        .title("Moodboard - Pavilion")
        .inner_size(1200.0, 760.0)
        .min_inner_size(900.0, 580.0)
        .resizable(true)
        .maximizable(true)
        .center()
        .decorations(true)
        .additional_browser_args(WEBVIEW_BROWSER_ARGS)
        .build()
        .map_err(|e| e.to_string())?;
    let _ = win.show();
    let _ = win.set_focus();
    Ok(())
}

#[tauri::command]
async fn load_moodboards() -> Option<String> {
    tauri::async_runtime::spawn_blocking(moodboard::load_boards)
        .await
        .ok()
        .flatten()
}

#[tauri::command]
async fn save_moodboards(data: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || moodboard::save_boards(&data))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn fetch_moodboard_link_preview(url: String) -> Result<moodboard::LinkPreview, String> {
    tauri::async_runtime::spawn_blocking(move || moodboard::fetch_link_preview(&url))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn fetch_moodboard_image_data_url(url: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || moodboard::fetch_image_data_url(&url))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn open_japanese_window(app: tauri::AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("japanese") {
        let _ = win.unminimize();
        let _ = win.show();
        let _ = win.set_focus();
        return Ok(());
    }

    let win = WebviewWindowBuilder::new(&app, "japanese", WebviewUrl::App("pages/japanese.html".into()))
        .title("Kana Pop - Learn Japanese")
        .inner_size(880.0, 640.0)
        .min_inner_size(760.0, 540.0)
        .resizable(true)
        .maximizable(true)
        .center()
        .decorations(true)
        .additional_browser_args(WEBVIEW_BROWSER_ARGS)
        .build()
        .map_err(|e| e.to_string())?;
    let _ = win.show();
    let _ = win.set_focus();
    Ok(())
}

#[tauri::command]
async fn open_japanese_quiz_window(
    app: tauri::AppHandle,
    force: bool,
    pause_fullscreen: bool,
) -> Result<(), String> {
    if !force
        && pause_fullscreen
        && shell::is_any_monitor_fullscreen(
            MONITOR_PHYS_X.load(Ordering::Relaxed),
            MONITOR_PHYS_Y.load(Ordering::Relaxed),
            MONITOR_PHYS_W.load(Ordering::Relaxed),
            MONITOR_PHYS_H.load(Ordering::Relaxed),
        )
    {
        return Ok(());
    }

    if let Some(win) = app.get_webview_window("japanese-quiz") {
        let _ = win.show();
        let _ = win.unminimize();
        let _ = win.set_focus();
        return Ok(());
    }

    WebviewWindowBuilder::new(&app, "japanese-quiz", WebviewUrl::App("pages/japanese-quiz.html".into()))
        .title("Kana Pop Quiz")
        .inner_size(380.0, 350.0)
        .resizable(false)
        .maximizable(false)
        .decorations(false)
        .transparent(true)
        .always_on_top(true)
        .skip_taskbar(true)
        .center()
        .additional_browser_args(WEBVIEW_BROWSER_ARGS)
        .build()
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
async fn close_japanese_quiz_window(app: tauri::AppHandle) {
    if let Some(win) = app.get_webview_window("japanese-quiz") {
        let _ = win.close();
        trim_working_set();
    }
}

#[tauri::command]
fn restart_app(app: tauri::AppHandle) {
    MONITOR_RUNNING.store(false, Ordering::SeqCst);
    taskbar::restore_all_merged_titlebars();
    genie::shutdown();
    shell::shutdown();
    app.restart();
}

#[tauri::command]
fn quit_app(app: tauri::AppHandle, lang: Option<String>) {
    let language = lang.unwrap_or_else(|| "en".to_string());
    thread::spawn(move || {
        if shell::confirm_quit(&language) {
            app.exit(0);
        }
    });
}

fn work_area() -> Option<(i32, i32, i32, i32)> {
    let mut rect = RECT {
        left: 0,
        top: 0,
        right: 0,
        bottom: 0,
    };

    let ok = unsafe {
        SystemParametersInfoW(
            SPI_GETWORKAREA,
            0,
            &mut rect as *mut RECT as *mut core::ffi::c_void,
            0,
        )
    };

    if ok == 0 {
        None
    } else {
        Some((rect.left, rect.top, rect.right, rect.bottom))
    }
}

fn create_overlay_windows(app: &tauri::App) -> tauri::Result<()> {
    let primary = app.primary_monitor()?;
    let (phys_x, phys_y, phys_w, phys_h, scale) = match &primary {
        Some(monitor) => (
            monitor.position().x,
            monitor.position().y,
            monitor.size().width as i32,
            monitor.size().height as i32,
            monitor.scale_factor(),
        ),
        None => (0, 0, 1920, 1080, 1.0),
    };

    MONITOR_PHYS_X.store(phys_x, Ordering::Relaxed);
    MONITOR_PHYS_Y.store(phys_y, Ordering::Relaxed);
    MONITOR_PHYS_W.store(phys_w, Ordering::Relaxed);
    MONITOR_PHYS_H.store(phys_h, Ordering::Relaxed);
    MONITOR_SCALE_MILLI.store((scale * 1000.0).round() as i32, Ordering::Relaxed);

    let replace_taskbar = shell::should_replace_taskbar();
    let autohide_dock = shell::init_autohide_dock();
    let screen_w = phys_w as f64 / scale;
    let dock_window_w = (screen_w - 32.0).clamp(600.0, 1600.0);

    let top_phys_h = ((TOPBAR_HEIGHT * scale).round() as i32).max(1);
    let dock_phys_w = ((dock_window_w * scale).round() as i32).max(1);
    let dock_phys_h = ((DOCK_WINDOW_HEIGHT * scale).round() as i32).max(1);
    let dock_reserved_phys = if autohide_dock {
        0
    } else {
        ((DOCK_RESERVED_HEIGHT * scale).round() as i32).max(1)
    };

    let work_bottom_phys = if replace_taskbar {
        phys_y + phys_h
    } else {
        work_area()
            .map(|(_, _, _, bottom)| bottom)
            .unwrap_or(phys_y + phys_h)
    };

    let dock_x_phys = phys_x + ((phys_w - dock_phys_w) / 2).max(0);
    let dock_y_phys = (work_bottom_phys - dock_phys_h).max(phys_y);

    let topbar = WebviewWindowBuilder::new(app, "topbar", WebviewUrl::App("pages/topbar.html".into()))
        .title("Pavilion Top Bar")
        .inner_size(screen_w, TOPBAR_HEIGHT)
        .position(phys_x as f64 / scale, phys_y as f64 / scale)
        .decorations(false)
        .transparent(true)
        .always_on_top(true)
        .skip_taskbar(true)
        .resizable(false)
        .shadow(false)
        .focused(false)
        .additional_browser_args(WEBVIEW_BROWSER_ARGS)
        .build()?;

    let dock = WebviewWindowBuilder::new(app, "dock", WebviewUrl::App("pages/dock.html".into()))
        .title("Pavilion Dock")
        .inner_size(dock_window_w, DOCK_WINDOW_HEIGHT)
        .position(dock_x_phys as f64 / scale, dock_y_phys as f64 / scale)
        .decorations(false)
        .transparent(true)
        .always_on_top(true)
        .skip_taskbar(true)
        .resizable(false)
        .shadow(false)
        .focused(false)
        .additional_browser_args(WEBVIEW_BROWSER_ARGS)
        .build()?;

    let topbar_hwnd = topbar.hwnd().map(|hwnd| hwnd.0 as isize).unwrap_or(0);
    let dock_hwnd = dock.hwnd().map(|hwnd| hwnd.0 as isize).unwrap_or(0);

    shell::place_topbar(topbar_hwnd, phys_x, phys_y, phys_w, top_phys_h);
    shell::place_dock(dock_hwnd, dock_x_phys, dock_y_phys, dock_phys_w, dock_phys_h);

    // Multi-monitor: add a top bar on every secondary monitor
    if let Ok(monitors) = app.available_monitors() {
        for (idx, mon) in monitors.into_iter().enumerate() {
            let mx = mon.position().x;
            let my = mon.position().y;
            let mw = mon.size().width as i32;
            let mh = mon.size().height as i32;
            let mscale = mon.scale_factor();
            if mx == phys_x && my == phys_y {
                continue;
            }
            let m_top_h = ((TOPBAR_HEIGHT * mscale).round() as i32).max(1);
            if let Ok(extra) = WebviewWindowBuilder::new(
                app,
                format!("topbar-mon-{idx}"),
                WebviewUrl::App("pages/topbar.html".into()),
            )
            .title("Pavilion Top Bar")
            .inner_size(mw as f64 / mscale, TOPBAR_HEIGHT)
            .position(mx as f64 / mscale, my as f64 / mscale)
            .decorations(false)
            .transparent(true)
            .always_on_top(true)
            .skip_taskbar(true)
            .resizable(false)
            .shadow(false)
            .focused(false)
            .additional_browser_args(WEBVIEW_BROWSER_ARGS)
            .build()
            {
                let hwnd = extra.hwnd().map(|h| h.0 as isize).unwrap_or(0);
                shell::add_secondary_topbar(hwnd, mx, my, mw, mh, m_top_h);
            }
        }
    }

    if replace_taskbar && topbar_hwnd != 0 && dock_hwnd != 0 {
        shell::hide_native_taskbar();
        shell::register_appbars(
            topbar_hwnd,
            dock_hwnd,
            phys_w,
            phys_h,
            top_phys_h,
            dock_reserved_phys,
        );
        shell::start_shell_watcher();
    shell::start_win_key_hook(app.handle().clone());
        shell::spawn_taskbar_watchdog();
    }

    if dock_hwnd != 0 {
        let initial_w = ((pill_width_logical(12) * scale).round() as i32).max(1);
        let pill_h_phys = ((DOCK_PILL_HEIGHT * scale).round() as i32).max(1);
        let margin_phys = ((DOCK_BOTTOM_MARGIN * scale).round() as i32).max(1);
        let pill_left = phys_x + (phys_w - initial_w) / 2;
        let pill_right = pill_left + initial_w;
        let pill_bottom = dock_y_phys + dock_phys_h - margin_phys;
        let pill_top = pill_bottom - pill_h_phys;
        shell::start_dock_clickthrough(
            dock.clone(),
            pill_left,
            pill_top,
            pill_right,
            pill_bottom,
            work_bottom_phys,
        );
    }

    start_system_monitor(app.handle().clone());
    start_spotlight_hotkey(app.handle().clone());
    genie::start_minimize_hook();

    Ok(())
}

#[link(name = "kernel32")]
extern "system" {
    fn CreateMutexW(
        lp_mutex_attributes: *mut std::ffi::c_void,
        b_initial_owner: i32,
        lp_name: *const u16,
    ) -> *mut std::ffi::c_void;
    fn GetLastError() -> u32;
}

/// Ensures only one Pavilion Space instance runs at a time (prevents duplicate Top Bar / Dock).
pub fn acquire_single_instance_lock() -> bool {
    static INSTANCE_MUTEX: std::sync::atomic::AtomicIsize = std::sync::atomic::AtomicIsize::new(0);
    const ERROR_ALREADY_EXISTS: u32 = 183;
    let name: Vec<u16> = "Local\\PavilionSpaceSingleInstance_v1"
        .encode_utf16()
        .chain(Some(0))
        .collect();
    unsafe {
        let h = CreateMutexW(std::ptr::null_mut(), 1, name.as_ptr());
        if h.is_null() {
            return true;
        }
        if GetLastError() == ERROR_ALREADY_EXISTS {
            return false;
        }
        INSTANCE_MUTEX.store(h as isize, Ordering::SeqCst);
        true
    }
}

pub fn handle_watchdog_mode() -> bool {
    shell::handle_watchdog_mode()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .manage(Mutex::new(init_network_state()))
        .invoke_handler(tauri::generate_handler![
            network_stats,
            active_window,
            active_window_icon,
            active_window_state,
            dock_visible,
            get_autohide_dock,
            set_autohide_dock,
            set_topbar_expanded,
            set_dock_menu_open,
            get_system_status,
            get_system_monitor,
            get_media_info,
            media_control,
            toggle_mute,
            set_volume,
            get_autostart,
            set_autostart,
            close_window,
            taskbar_items,
            activate_taskbar_item,
            running_apps,
            launch_dock_app,
            get_tray_items,
            activate_tray_item,
            quit_tray_item,
            open_native_tray,
            toggle_mic_mute,
            get_brightness,
            set_brightness,
            open_notifications,
            open_clipboard_history,
            snap_active_window,
            spotlight_apps,
            launch_path,
            get_windows_accent_color,
            get_app_version,
            open_external_url,
            window_control_active,
            set_spotlight_hotkey,
            set_titlebar_excluded_apps,
            set_custom_titlebar_tuck_config,
            set_merge_titlebar_enabled,
            set_autohide_topbar_tabbed,
            list_app_audio_sessions,
            set_app_audio_volume,
            toggle_app_audio_mute,
            get_keep_awake,
            set_keep_awake,
            trim_memory_now,
            clean_system_ram,
            get_genie_enabled,
            set_genie_enabled,
            set_genie_duration_ms,
            get_taskbar_hidden,
            set_taskbar_hidden,
            set_dock_show_delay_ms,
            set_dock_hide_delay_ms,
            set_animation_fps,
            set_dock_trigger_mode,
            set_dock_follow_cursor,
            export_pavilion_backup,
            get_audio_outputs,
            set_audio_output,
            open_settings_window,
            open_start_menu_window,
            hide_start_menu_window,
            set_win_key_hook_enabled,
            get_start_menu_apps,
            get_start_menu_profile,
            get_path_icons,
            get_displays,
            set_display_refresh_rate,
            set_display_orientation,
            identify_displays,
            open_user_folder,
            power_action,
            open_japanese_window,
            open_moodboard_window,
            load_moodboards,
            save_moodboards,
            fetch_moodboard_link_preview,
            fetch_moodboard_image_data_url,
            open_japanese_quiz_window,
            close_japanese_quiz_window,
            restart_app,
            quit_app
        ])
        .setup(|app| {
            create_overlay_windows(app)?;
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building Pavilion Space");

    app.run(|_handle, event| {
        if let tauri::RunEvent::Exit = event {
            MONITOR_RUNNING.store(false, Ordering::SeqCst);
            taskbar::restore_all_merged_titlebars();
            genie::shutdown();
            shell::shutdown();
        }
    });
}
