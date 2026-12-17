mod shell;
mod system_status;
mod taskbar;

use std::sync::atomic::{AtomicBool, AtomicI32, Ordering};
use std::sync::Mutex;
use std::thread;
use std::time::{Duration, Instant};

use serde::Serialize;
use sysinfo::Networks;
use tauri::{Emitter, Manager, WebviewUrl, WebviewWindowBuilder};
use windows_sys::Win32::Foundation::RECT;
use windows_sys::Win32::UI::WindowsAndMessaging::{
    GetForegroundWindow, GetWindowTextLengthW, GetWindowTextW, SystemParametersInfoW,
    SPI_GETWORKAREA,
};

const TOPBAR_HEIGHT: f64 = 30.0;
const DOCK_WINDOW_HEIGHT: f64 = 104.0;
const DOCK_BOTTOM_MARGIN: f64 = 8.0;
const DOCK_PILL_HEIGHT: f64 = 56.0;
const DOCK_ICON_SIZE: f64 = 40.0;
const DOCK_GAP: f64 = 6.0;
const DOCK_PADDING_X: f64 = 8.0;
const DOCK_BORDER: f64 = 1.0;
const DOCK_DIVIDER_EXTRA: f64 = 16.0;
const DOCK_RESERVED_HEIGHT: f64 = DOCK_PILL_HEIGHT + DOCK_BOTTOM_MARGIN;

const MONITOR_TICK: Duration = Duration::from_millis(250);

static MONITOR_PHYS_W: AtomicI32 = AtomicI32::new(1920);
static MONITOR_SCALE_MILLI: AtomicI32 = AtomicI32::new(1000);
static MONITOR_RUNNING: AtomicBool = AtomicBool::new(false);

#[inline]
fn pill_width_logical(item_count: usize) -> f64 {
    let count = (item_count + 1).max(1) as f64; // +1 untuk Recycle Bin di pojok kanan
    DOCK_BORDER * 2.0
        + DOCK_PADDING_X * 2.0
        + DOCK_ICON_SIZE * count
        + DOCK_GAP * (count - 1.0)
        + DOCK_DIVIDER_EXTRA
}

fn sync_dock_pill_width(item_count: usize) {
    let phys_w = MONITOR_PHYS_W.load(Ordering::Relaxed);
    let scale = MONITOR_SCALE_MILLI.load(Ordering::Relaxed) as f64 / 1000.0;
    let pill_w_phys = ((pill_width_logical(item_count) * scale).round() as i32)
        .clamp(1, (phys_w - 16).max(1));
    let left = (phys_w - pill_w_phys) / 2;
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
fn start_system_monitor(app: tauri::AppHandle) {
    if MONITOR_RUNNING.swap(true, Ordering::SeqCst) {
        return;
    }

    thread::spawn(move || {
        let mut tick: u64 = 0;
        let mut last_title = String::new();
        let mut last_taskbar_fp: Option<u64> = None;
        let mut last_status: Option<system_status::SystemStatus> = None;

        while MONITOR_RUNNING.load(Ordering::Relaxed) {
            let title = read_active_window_title();
            if title != last_title {
                let _ = app.emit("pavilion://active-window", &title);
                last_title = title;
            }

            if tick % 4 == 0 {
                let net_state = app.state::<Mutex<NetworkState>>();
                let stats = sample_network_stats(&net_state);
                let _ = app.emit("pavilion://network", stats);

                let status = system_status::read_system_status();
                if last_status != Some(status) {
                    let _ = app.emit("pavilion://system-status", status);
                    last_status = Some(status);
                }

                let items = taskbar::list_taskbar_items();
                let fp = taskbar::compute_fingerprint(&items);
                if last_taskbar_fp != Some(fp) {
                    sync_dock_pill_width(items.len());
                    let _ = app.emit("pavilion://taskbar", &items);
                    last_taskbar_fp = Some(fp);
                }
            }

            tick = tick.wrapping_add(1);
            thread::sleep(MONITOR_TICK);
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
fn get_system_status() -> system_status::SystemStatus {
    system_status::read_system_status()
}

#[tauri::command]
fn toggle_mute(app: tauri::AppHandle) -> Result<system_status::SystemStatus, String> {
    let updated = system_status::toggle_mute()?;
    let _ = app.emit("pavilion://system-status", updated);
    Ok(updated)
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
    let monitor = app.primary_monitor()?;
    let (phys_w, phys_h, scale) = match monitor {
        Some(monitor) => (
            monitor.size().width as i32,
            monitor.size().height as i32,
            monitor.scale_factor(),
        ),
        None => (1920, 1080, 1.0),
    };

    MONITOR_PHYS_W.store(phys_w, Ordering::Relaxed);
    MONITOR_SCALE_MILLI.store((scale * 1000.0).round() as i32, Ordering::Relaxed);

    let replace_taskbar = shell::should_replace_taskbar();
    let autohide_dock = shell::should_autohide_dock();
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
        phys_h
    } else {
        work_area()
            .map(|(_, _, _, bottom)| bottom)
            .unwrap_or(phys_h)
    };

    let dock_x_phys = ((phys_w - dock_phys_w) / 2).max(0);
    let dock_y_phys = (work_bottom_phys - dock_phys_h).max(0);

    let topbar = WebviewWindowBuilder::new(app, "topbar", WebviewUrl::App("topbar.html".into()))
        .title("Pavilion Top Bar")
        .inner_size(screen_w, TOPBAR_HEIGHT)
        .position(0.0, 0.0)
        .decorations(false)
        .transparent(true)
        .always_on_top(true)
        .skip_taskbar(true)
        .resizable(false)
        .shadow(false)
        .focused(false)
        .build()?;

    let dock = WebviewWindowBuilder::new(app, "dock", WebviewUrl::App("dock.html".into()))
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
        .build()?;

    let topbar_hwnd = topbar.hwnd().map(|hwnd| hwnd.0 as isize).unwrap_or(0);
    let dock_hwnd = dock.hwnd().map(|hwnd| hwnd.0 as isize).unwrap_or(0);

    shell::place_topbar(topbar_hwnd, 0, 0, phys_w, top_phys_h);
    shell::place_dock(dock_hwnd, dock_x_phys, dock_y_phys, dock_phys_w, dock_phys_h);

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
        let pill_left = (phys_w - initial_w) / 2;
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
            autohide_dock,
        );
    }

    start_system_monitor(app.handle().clone());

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
            get_system_status,
            toggle_mute,
            taskbar_items,
            activate_taskbar_item,
            running_apps,
            launch_dock_app,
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
            shell::shutdown();
        }
    });
}
