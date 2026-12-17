mod shell;

use std::collections::HashSet;
use std::sync::Mutex;
use std::time::Instant;

use serde::Serialize;
use sysinfo::{Networks, ProcessesToUpdate, System};
use tauri::{WebviewUrl, WebviewWindowBuilder};
use windows_sys::Win32::Foundation::RECT;
use windows_sys::Win32::UI::WindowsAndMessaging::{
    GetForegroundWindow, GetWindowTextLengthW, GetWindowTextW, SystemParametersInfoW,
    SPI_GETWORKAREA,
};

const TOPBAR_HEIGHT: f64 = 30.0;
const DOCK_WINDOW_WIDTH: f64 = 600.0;
const DOCK_WINDOW_HEIGHT: f64 = 104.0;
/// Hidden hover/tooltip headroom below the pill (logical px). The dock window
/// is taller than the visible pill so tooltips and the hover lift can render;
/// the work area only reserves the visible footprint (pill + bottom margin)
/// and the headroom is made click-through.
const DOCK_BOTTOM_MARGIN: f64 = 8.0;
const DOCK_PILL_HEIGHT: f64 = 56.0;
const DOCK_PILL_WIDTH: f64 = 564.0;
/// Keep in sync with `src/styles/tokens.css` and `src/components/Dock.tsx`.
const DOCK_ITEM_COUNT: i32 = 12;
const DOCK_ICON_SIZE: f64 = 40.0;
const DOCK_GAP: f64 = 6.0;
const DOCK_PADDING_X: f64 = 8.0;
const DOCK_PADDING_Y: f64 = 7.0;
const DOCK_BORDER: f64 = 1.0;

const _: () = {
    let computed_w = DOCK_BORDER * 2.0
        + DOCK_PADDING_X * 2.0
        + DOCK_ICON_SIZE * DOCK_ITEM_COUNT as f64
        + DOCK_GAP * (DOCK_ITEM_COUNT as f64 - 1.0);
    assert!((computed_w - DOCK_PILL_WIDTH).abs() < 0.01);
    let computed_h = DOCK_BORDER * 2.0 + DOCK_PADDING_Y * 2.0 + DOCK_ICON_SIZE;
    assert!((computed_h - DOCK_PILL_HEIGHT).abs() < 0.01);
};
const DOCK_RESERVED_HEIGHT: f64 = DOCK_PILL_HEIGHT + DOCK_BOTTOM_MARGIN;

struct NetworkState {
    networks: Option<Networks>,
    last_tick: Instant,
    last_rx: u64,
    last_tx: u64,
}

#[derive(Serialize)]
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

#[tauri::command]
fn network_stats(state: tauri::State<'_, Mutex<NetworkState>>) -> NetworkStats {
    let mut state = match state.lock() {
        Ok(guard) => guard,
        Err(poisoned) => poisoned.into_inner(),
    };

    let Some(networks) = state.networks.as_mut() else {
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
        .duration_since(state.last_tick)
        .as_secs_f64()
        .clamp(0.05, 60.0);

    let rx_diff = rx_total.saturating_sub(state.last_rx);
    let tx_diff = tx_total.saturating_sub(state.last_tx);

    state.last_tick = now;
    state.last_rx = rx_total;
    state.last_tx = tx_total;

    NetworkStats {
        down_bps: rx_diff as f64 / elapsed,
        up_bps: tx_diff as f64 / elapsed,
        total_bytes: rx_total.saturating_add(tx_total),
    }
}

#[tauri::command]
fn active_window() -> String {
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

/// Dock ids whose real Windows apps are currently running.
#[tauri::command]
fn running_apps() -> Vec<String> {
    let Ok(mut system) = System::new() else {
        return Vec::new();
    };
    system.refresh_processes(ProcessesToUpdate::All, true);

    let names: HashSet<String> = system
        .processes()
        .values()
        .map(|process| process.name().to_string_lossy().to_ascii_lowercase())
        .collect();

    let has_any = |candidates: &[&str]| candidates.iter().any(|name| names.contains(*name));
    let mut apps: Vec<&str> = Vec::new();

    if has_any(&[
        "zen.exe",
        "firefox.exe",
        "chrome.exe",
        "msedge.exe",
        "brave.exe",
        "opera.exe",
        "vivaldi.exe",
    ]) {
        apps.push("browser");
    }
    if has_any(&["olk.exe", "outlook.exe", "hxcalendarappimm.exe"]) {
        apps.push("calendar");
    }
    if shell::has_open_explorer_window() {
        apps.push("files");
    }
    if has_any(&["winstore.app.exe"]) {
        apps.push("store");
    }
    if has_any(&["notepad.exe"]) {
        apps.push("notes");
    }
    if has_any(&["todos.exe"]) {
        apps.push("tasks");
    }
    if has_any(&["windowsterminal.exe", "wt.exe"]) {
        apps.push("terminal");
    }
    if has_any(&["systemsettings.exe"]) {
        apps.push("settings");
    }
    if names.iter().any(|name| name.starts_with("whatsapp")) {
        apps.push("chat");
    }
    if has_any(&["steam.exe", "xboxpcapp.exe"]) {
        apps.push("games");
    }

    apps.into_iter().map(str::to_string).collect()
}

#[tauri::command]
fn launch_dock_app(id: String) -> Result<(), String> {
    shell::launch_dock_app(&id)
}

#[tauri::command]
fn quit_app(app: tauri::AppHandle) {
    std::thread::spawn(move || {
        if shell::confirm_quit() {
            app.exit(0);
        }
    });
}

/// Work area (screen minus taskbar), in physical pixels.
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

    let replace_taskbar = shell::should_replace_taskbar();

    let top_phys_h = ((TOPBAR_HEIGHT * scale).round() as i32).max(1);
    let dock_phys_w = ((DOCK_WINDOW_WIDTH * scale).round() as i32).max(1);
    let dock_phys_h = ((DOCK_WINDOW_HEIGHT * scale).round() as i32).max(1);
    let dock_reserved_phys = ((DOCK_RESERVED_HEIGHT * scale).round() as i32).max(1);

    let screen_w = phys_w as f64 / scale;

    // When we replace the taskbar the dock sits on the bottom edge of the
    // monitor; in "keep taskbar" mode it stays above the native taskbar.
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
        .inner_size(DOCK_WINDOW_WIDTH, DOCK_WINDOW_HEIGHT)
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

    // The borderless bar window gets inflated to a minimum height by tao/Windows,
    // so pin both overlays to exact physical pixel geometry. The targets are
    // stored so the shell watcher can re-pin them if Windows moves a topmost
    // window into the work area after it changes.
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

    // Only the visible pill of the dock window accepts the mouse; the
    // transparent headroom above it lets clicks and hover reach windows
    // behind (the work area ends at the top of the pill).
    if dock_hwnd != 0 {
        let pill_w_phys = ((DOCK_PILL_WIDTH * scale).round() as i32).max(1);
        let pill_h_phys = ((DOCK_PILL_HEIGHT * scale).round() as i32).max(1);
        let margin_phys = ((DOCK_BOTTOM_MARGIN * scale).round() as i32).max(1);
        let pill_left = dock_x_phys + (dock_phys_w - pill_w_phys) / 2;
        let pill_right = pill_left + pill_w_phys;
        let pill_bottom = dock_y_phys + dock_phys_h - margin_phys;
        let pill_top = pill_bottom - pill_h_phys;
        shell::start_dock_clickthrough(dock.clone(), pill_left, pill_top, pill_right, pill_bottom);
    }

    Ok(())
}

/// Used by `main()` to detect the hidden taskbar-restore watchdog mode.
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
            shell::shutdown();
        }
    });
}
