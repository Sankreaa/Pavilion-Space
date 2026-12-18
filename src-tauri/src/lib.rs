mod genie;
mod media;
mod shell;
mod system_status;
mod taskbar;
mod tray;

use std::sync::atomic::{AtomicBool, AtomicI32, AtomicU32, Ordering};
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
const TOPBAR_EXPANDED_HEIGHT: f64 = 430.0;
const DOCK_WINDOW_HEIGHT: f64 = 112.0;
const DOCK_BOTTOM_MARGIN: f64 = 8.0;
const DOCK_PILL_HEIGHT: f64 = 56.0;
const DOCK_ICON_SIZE: f64 = 48.0;
const DOCK_GAP: f64 = 6.0;
const DOCK_PADDING_X: f64 = 8.0;
const DOCK_BORDER: f64 = 1.0;
const DOCK_DIVIDER_EXTRA: f64 = 16.0;
const DOCK_RESERVED_HEIGHT: f64 = DOCK_PILL_HEIGHT + DOCK_BOTTOM_MARGIN;

const MONITOR_TICK: Duration = Duration::from_millis(1000);
const WEBVIEW_BROWSER_ARGS: &str = "--disable-features=msEdgeSidebarV2,Translate,OptimizationHints,MediaRouter,CalculateNativeWinOcclusion --disable-background-networking --disable-component-update --disable-extensions --disable-sync --disable-speech-api --disk-cache-size=1 --media-cache-size=1 --js-flags=--max-old-space-size=64";

static MONITOR_PHYS_X: AtomicI32 = AtomicI32::new(0);
static MONITOR_PHYS_Y: AtomicI32 = AtomicI32::new(0);
static MONITOR_PHYS_W: AtomicI32 = AtomicI32::new(1920);
static MONITOR_PHYS_H: AtomicI32 = AtomicI32::new(1080);
static MONITOR_SCALE_MILLI: AtomicI32 = AtomicI32::new(1000);
static MONITOR_RUNNING: AtomicBool = AtomicBool::new(false);
static MERGE_TITLEBAR_ENABLED: AtomicBool = AtomicBool::new(true);
static AUTOHIDE_TOPBAR_TABBED: AtomicBool = AtomicBool::new(true);

#[derive(Serialize, Clone, Copy, PartialEq, Eq)]
struct ActiveWindowState {
    has_window: bool,
    maximized: bool,
}

#[inline]
fn pill_width_logical(item_count: usize) -> f64 {
    let count = (item_count + 1).max(1) as f64;
    DOCK_BORDER * 2.0
        + DOCK_PADDING_X * 2.0
        + DOCK_ICON_SIZE * count
        + DOCK_GAP * (count - 1.0)
        + DOCK_DIVIDER_EXTRA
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
    if event == EVENT_OBJECT_LOCATIONCHANGE && hwnd != GetForegroundWindow() {
        return;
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

    thread::spawn(move || {
        let mut tick: u64 = 0;
        let mut last_fg_hwnd: isize = 0;
        let mut is_fs = false;
        let mut last_title = String::new();
        let mut last_win_state: Option<ActiveWindowState> = None;
        let mut last_net: Option<NetworkStats> = None;
        let mut last_taskbar_fp: Option<u64> = None;
        let mut last_status: Option<system_status::SystemStatus> = None;
        let mut last_media: Option<Option<media::MediaInfo>> = None;
        let mut was_dock_visible = shell::is_dock_visible();
        let mut last_periodic = Instant::now() - MONITOR_TICK;

        let pair = MONITOR_WAKE.get_or_init(|| (Mutex::new(false), Condvar::new()));

        while MONITOR_RUNNING.load(Ordering::Relaxed) {
            let fg_dirty = FG_EVENT_DIRTY.swap(false, Ordering::AcqRel);
            let now = Instant::now();
            let periodic_due = now.duration_since(last_periodic) >= MONITOR_TICK;

            // Event-driven foreground/maximize/fullscreen sync (0ms on WinEvent, 1s fallback)
            let fg_hwnd = unsafe { GetForegroundWindow() as isize };
            if fg_dirty || periodic_due || fg_hwnd != last_fg_hwnd {
                last_fg_hwnd = fg_hwnd;

                is_fs = shell::is_foreground_fullscreen(
                    MONITOR_PHYS_X.load(Ordering::Relaxed),
                    MONITOR_PHYS_Y.load(Ordering::Relaxed),
                    MONITOR_PHYS_W.load(Ordering::Relaxed),
                    MONITOR_PHYS_H.load(Ordering::Relaxed),
                );
                shell::set_fullscreen_active(is_fs);

                let title = read_active_window_title();
                if title != last_title {
                    emit_to_topbars(&app, "pavilion://active-window", &title);
                    last_title = title;
                }

                let (has_window, maximized) = taskbar::sync_maximized_titlebar(
                    fg_hwnd,
                    is_fs,
                    MERGE_TITLEBAR_ENABLED.load(Ordering::Relaxed),
                    AUTOHIDE_TOPBAR_TABBED.load(Ordering::Relaxed),
                );
                let st = ActiveWindowState { has_window, maximized };
                if last_win_state != Some(st) {
                    emit_to_topbars(&app, "pavilion://active-window-state", st);
                    last_win_state = Some(st);
                }
            }

            if periodic_due {
                last_periodic = now;

                // Refresh Wi-Fi via native wlanapi.dll every 10s & free idle sysinfo table
                if tick % 10 == 0 {
                    system_status::refresh_wifi_async();
                    system_status::drop_idle_system_monitor();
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
            }

            // Sleep until next 1s periodic tick or instant wake from SetWinEventHook
            let wait_dur = MONITOR_TICK.saturating_sub(last_periodic.elapsed());
            if let Ok(mut woken) = pair.0.lock() {
                if !*woken && !FG_EVENT_DIRTY.load(Ordering::Acquire) {
                    let (guard, _) = pair.1.wait_timeout(woken, wait_dur).unwrap_or_else(|e| e.into_inner());
                    woken = guard;
                }
                *woken = false;
            }
        }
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
    shell::set_topbar_height_for_hwnd(hwnd, ((h * scale).round() as i32).max(1));
}

#[tauri::command]
fn set_dock_menu_open(open: bool) {
    shell::set_dock_menu_open(open);
}

#[tauri::command]
fn get_system_status() -> system_status::SystemStatus {
    system_status::read_system_status()
}

#[tauri::command]
fn get_system_monitor() -> system_status::SystemMonitorStats {
    system_status::read_system_monitor()
}

#[tauri::command]
fn get_media_info() -> Option<media::MediaInfo> {
    media::read_media_info()
}

#[tauri::command]
fn media_control(
    app: tauri::AppHandle,
    action: String,
) -> Result<Option<media::MediaInfo>, String> {
    let updated = media::media_control(&action)?;
    emit_to_topbars(&app, "pavilion://media", &updated);
    Ok(updated)
}

#[tauri::command]
fn toggle_mute(app: tauri::AppHandle) -> Result<system_status::SystemStatus, String> {
    let updated = system_status::toggle_mute()?;
    emit_to_topbars(&app, "pavilion://system-status", &updated);
    Ok(updated)
}

#[tauri::command]
fn set_volume(
    app: tauri::AppHandle,
    percent: u8,
) -> Result<system_status::SystemStatus, String> {
    let updated = system_status::set_volume(percent)?;
    emit_to_topbars(&app, "pavilion://system-status", &updated);
    Ok(updated)
}

#[tauri::command]
fn get_autostart() -> bool {
    system_status::is_autostart_enabled()
}

#[tauri::command]
fn set_autostart(enabled: bool) -> Result<bool, String> {
    system_status::set_autostart_enabled(enabled)
}

#[tauri::command]
fn close_window(hwnd: isize) -> Result<(), String> {
    shell::close_window(hwnd)
}

#[tauri::command]
fn taskbar_items() -> Vec<taskbar::TaskbarItem> {
    let items = taskbar::list_taskbar_items();
    sync_dock_pill_width(items.len());
    items
}

#[tauri::command]
fn activate_taskbar_item(
    target: String,
    hwnd: Option<isize>,
    icon_x: Option<i32>,
    icon_y: Option<i32>,
) -> Result<String, String> {
    taskbar::activate_item(&target, hwnd, icon_x, icon_y).map(str::to_string)
}

#[tauri::command]
fn running_apps() -> Vec<String> {
    Vec::new()
}

#[tauri::command]
fn launch_dock_app(id: String) -> Result<(), String> {
    shell::launch_dock_app(&id)
}

#[tauri::command]
fn get_tray_items() -> Vec<tray::TrayItem> {
    tray::list_tray_items()
}

#[tauri::command]
fn activate_tray_item(pid: u32, exe_path: String) -> Result<(), String> {
    tray::activate_tray_item(pid, &exe_path)
}

#[tauri::command]
fn quit_tray_item(pid: u32) -> Result<(), String> {
    tray::quit_tray_item(pid)
}

#[tauri::command]
fn open_native_tray() {
    tray::open_native_tray();
}

#[tauri::command]
fn toggle_mic_mute(app: tauri::AppHandle) -> Result<system_status::SystemStatus, String> {
    let status = system_status::toggle_mic_mute()?;
    emit_to_topbars(&app, "pavilion://system-status", &status);
    Ok(status)
}

#[tauri::command]
fn get_brightness() -> Option<u8> {
    system_status::get_brightness()
}

#[tauri::command]
fn set_brightness(percent: u8) {
    system_status::set_brightness(percent);
}

#[tauri::command]
fn open_notifications() {
    shell::open_notifications();
}

#[tauri::command]
fn open_clipboard_history() {
    shell::open_clipboard_history();
}

#[tauri::command]
fn snap_active_window(mode: String) {
    shell::snap_active_window(&mode);
}

#[tauri::command]
fn spotlight_apps(query: String) -> Vec<shell::SpotlightApp> {
    shell::search_spotlight_apps(&query)
}

#[tauri::command]
fn launch_path(path: String) {
    shell::launch_file_path(&path);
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
fn open_external_url(url: String) -> Result<(), String> {
    shell::open_external_url(&url)
}

#[tauri::command]
fn window_control_active(action: String) -> Result<(), String> {
    taskbar::control_active_window(&action)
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
fn list_app_audio_sessions() -> Vec<system_status::AppAudioSession> {
    system_status::list_app_audio_sessions()
}

#[tauri::command]
fn set_app_audio_volume(pid: u32, percent: u8) -> Result<(), String> {
    system_status::set_app_audio_volume(pid, percent)
}

#[tauri::command]
fn toggle_app_audio_mute(pid: u32) -> Result<bool, String> {
    system_status::toggle_app_audio_mute(pid)
}

#[tauri::command]
fn trim_memory_now() {
    system_status::drop_idle_system_monitor();
    trim_working_set();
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
fn get_audio_outputs() -> Vec<system_status::AudioOutputDevice> {
    system_status::list_audio_outputs()
}

#[tauri::command]
fn set_audio_output(device_id: String) -> Result<(), String> {
    system_status::set_default_audio_output(&device_id)
}

#[tauri::command]
fn open_settings_window(app: tauri::AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("settings") {
        let _ = win.show();
        let _ = win.unminimize();
        let _ = win.set_focus();
        return Ok(());
    }

    WebviewWindowBuilder::new(&app, "settings", WebviewUrl::App("pages/settings.html".into()))
        .title("Pavilion Settings")
        .inner_size(640.0, 470.0)
        .resizable(false)
        .maximizable(false)
        .center()
        .decorations(true)
        .additional_browser_args(WEBVIEW_BROWSER_ARGS)
        .build()
        .map_err(|e| e.to_string())?;
    Ok(())
}


#[tauri::command]
fn open_japanese_window(app: tauri::AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("japanese") {
        let _ = win.show();
        let _ = win.unminimize();
        let _ = win.set_focus();
        return Ok(());
    }

    WebviewWindowBuilder::new(&app, "japanese", WebviewUrl::App("pages/japanese.html".into()))
        .title("Kana Pop — Learn Japanese")
        .inner_size(640.0, 490.0)
        .resizable(false)
        .maximizable(false)
        .center()
        .decorations(true)
        .additional_browser_args(WEBVIEW_BROWSER_ARGS)
        .build()
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
fn open_japanese_quiz_window(
    app: tauri::AppHandle,
    force: bool,
    pause_fullscreen: bool,
) -> Result<(), String> {
    if !force
        && pause_fullscreen
        && shell::is_foreground_fullscreen(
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
fn close_japanese_quiz_window(app: tauri::AppHandle) {
    if let Some(win) = app.get_webview_window("japanese-quiz") {
        let _ = win.close();
        trim_working_set();
    }
}

#[tauri::command]
fn restart_app(app: tauri::AppHandle) {
    MONITOR_RUNNING.store(false, Ordering::SeqCst);
    shell::shutdown();
    app.restart();
}

#[tauri::command]
fn quit_app(app: tauri::AppHandle) {
    thread::spawn(move || {
        if shell::confirm_quit() {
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
                shell::add_secondary_topbar(hwnd, mx, my, mw, m_top_h);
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
            set_merge_titlebar_enabled,
            set_autohide_topbar_tabbed,
            list_app_audio_sessions,
            set_app_audio_volume,
            toggle_app_audio_mute,
            trim_memory_now,
            get_genie_enabled,
            set_genie_enabled,
            set_genie_duration_ms,
            get_taskbar_hidden,
            set_taskbar_hidden,
            set_dock_show_delay_ms,
            get_audio_outputs,
            set_audio_output,
            open_settings_window,
            open_japanese_window,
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
