//! Win32 integration for Pavilion Space:
//! - replacing the native Windows taskbar (hide + watchdog restore on crash)
//! - reserving screen edges through the AppBar API so maximized windows use
//!   the work area instead of sitting underneath the top bar / dock
//! - keeping the always-on-top overlays pinned to the screen edges (Windows
//!   clamps topmost windows into the work area whenever that area changes)
//! - launching real Windows apps / URIs from the dock
//! - misc system actions (Show Desktop, quit confirmation)

use std::ffi::OsStr;
use std::mem::size_of;
use std::os::windows::ffi::OsStrExt;
use std::os::windows::process::CommandExt;
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicBool, AtomicI32, Ordering};
use std::sync::Mutex;
use std::thread;
use std::time::Duration;

use windows_sys::Win32::Foundation::{CloseHandle, HWND, LPARAM, POINT, RECT};
use windows_sys::Win32::System::Threading::{
    OpenProcess, WaitForSingleObject, CREATE_NO_WINDOW, INFINITE, PROCESS_SYNCHRONIZE,
};
use windows_sys::Win32::UI::Input::KeyboardAndMouse::{
    keybd_event, KEYEVENTF_KEYUP, VK_D, VK_LWIN,
};
use windows_sys::Win32::UI::Shell::{
    ShellExecuteW, SHAppBarMessage, ABE_BOTTOM, ABE_TOP, ABM_NEW, ABM_QUERYPOS, ABM_REMOVE,
    ABM_SETPOS, APPBARDATA,
};
use windows_sys::Win32::UI::WindowsAndMessaging::{
    EnumWindows, GetClassNameW, GetCursorPos, GetWindowRect, IsWindow, IsWindowVisible, MessageBoxW,
    SetWindowPos, ShowWindow, IDOK, MB_ICONQUESTION, MB_OKCANCEL, MB_SETFOREGROUND, MB_TOPMOST,
    SWP_NOACTIVATE, SWP_NOZORDER, SW_HIDE, SW_SHOWNOACTIVATE, SW_SHOWNORMAL,
};

const WATCHDOG_FLAG: &str = "--pavilion-restore-taskbar-watchdog";

/// How often the overlays are re-pinned to their target rectangles.
const LAYOUT_TICK: Duration = Duration::from_millis(120);
/// Every Nth layout tick also makes sure the native taskbar stays hidden.
const TASKBAR_CHECK_EVERY: u32 = 6;

static TASKBAR_HIDDEN: AtomicBool = AtomicBool::new(false);
static WATCHER_RUNNING: AtomicBool = AtomicBool::new(false);
static WATCHDOG_SPAWNED: AtomicBool = AtomicBool::new(false);
static CLICKTHROUGH_RUNNING: AtomicBool = AtomicBool::new(false);
static PILL_LEFT: AtomicI32 = AtomicI32::new(0);
static PILL_TOP: AtomicI32 = AtomicI32::new(0);
static PILL_RIGHT: AtomicI32 = AtomicI32::new(0);
static PILL_BOTTOM: AtomicI32 = AtomicI32::new(0);

#[derive(Clone, Copy)]
struct OverlayTarget {
    hwnd: isize,
    x: i32,
    y: i32,
    width: i32,
    height: i32,
}

static TOPBAR_TARGET: Mutex<Option<OverlayTarget>> = Mutex::new(None);
static DOCK_TARGET: Mutex<Option<OverlayTarget>> = Mutex::new(None);

fn wide(text: &str) -> Vec<u16> {
    OsStr::new(text).encode_wide().chain(std::iter::once(0)).collect()
}

/// Users can opt out of replacing the taskbar with `PAVILION_KEEP_TASKBAR=1`.
pub fn should_replace_taskbar() -> bool {
    !matches!(
        std::env::var("PAVILION_KEEP_TASKBAR").ok().as_deref(),
        Some("1") | Some("true") | Some("yes")
    )
}

/* -------------------------------------------------------------------------- */
/* Overlay geometry                                                           */
/* -------------------------------------------------------------------------- */

fn move_window(target: &OverlayTarget) {
    if target.hwnd == 0 {
        return;
    }
    unsafe {
        SetWindowPos(
            target.hwnd as HWND,
            std::ptr::null_mut(),
            target.x,
            target.y,
            target.width,
            target.height,
            SWP_NOZORDER | SWP_NOACTIVATE,
        );
    }
}

fn set_target(slot: &Mutex<Option<OverlayTarget>>, target: OverlayTarget) {
    if let Ok(mut guard) = slot.lock() {
        *guard = Some(target);
    }
    move_window(&target);
}

/// Pins the top bar overlay to an exact physical-pixel rectangle.
pub fn place_topbar(hwnd: isize, x: i32, y: i32, width: i32, height: i32) {
    set_target(
        &TOPBAR_TARGET,
        OverlayTarget {
            hwnd,
            x,
            y,
            width,
            height,
        },
    );
}

/// Pins the dock overlay to an exact physical-pixel rectangle.
pub fn place_dock(hwnd: isize, x: i32, y: i32, width: i32, height: i32) {
    set_target(
        &DOCK_TARGET,
        OverlayTarget {
            hwnd,
            x,
            y,
            width,
            height,
        },
    );
}

fn enforce_target(slot: &Mutex<Option<OverlayTarget>>) {
    let target = match slot.lock() {
        Ok(guard) => *guard,
        Err(_) => return,
    };
    let Some(target) = target else {
        return;
    };
    if target.hwnd == 0 {
        return;
    }

    let mut rect = RECT {
        left: 0,
        top: 0,
        right: 0,
        bottom: 0,
    };
    let ok = unsafe { GetWindowRect(target.hwnd as HWND, &mut rect) };
    let matches = ok != 0
        && rect.left == target.x
        && rect.top == target.y
        && rect.right == target.x + target.width
        && rect.bottom == target.y + target.height;
    if !matches {
        move_window(&target);
    }
}

fn enforce_targets() {
    enforce_target(&TOPBAR_TARGET);
    enforce_target(&DOCK_TARGET);
}

/* -------------------------------------------------------------------------- */
/* Native taskbar replacement                                                 */
/* -------------------------------------------------------------------------- */

fn tray_windows() -> Vec<HWND> {
    unsafe extern "system" fn collect(hwnd: HWND, lparam: LPARAM) -> i32 {
        let list = &mut *(lparam as *mut Vec<HWND>);
        let mut buf = [0u16; 64];
        let len = GetClassNameW(hwnd, buf.as_mut_ptr(), buf.len() as i32);
        if len > 0 {
            let class = String::from_utf16_lossy(&buf[..len as usize]);
            if class == "Shell_TrayWnd" || class == "Shell_SecondaryTrayWnd" {
                list.push(hwnd);
            }
        }
        1
    }

    let mut list: Vec<HWND> = Vec::new();
    unsafe {
        EnumWindows(Some(collect), &mut list as *mut Vec<HWND> as LPARAM);
    }
    list
}

fn hide_visible_tray_windows() {
    for hwnd in tray_windows() {
        if unsafe { IsWindowVisible(hwnd) } != 0 {
            unsafe {
                ShowWindow(hwnd, SW_HIDE);
            }
        }
    }
}

fn show_tray_windows() {
    for hwnd in tray_windows() {
        if unsafe { IsWindow(hwnd) } != 0 {
            unsafe {
                ShowWindow(hwnd, SW_SHOWNOACTIVATE);
            }
        }
    }
}

pub fn hide_native_taskbar() {
    TASKBAR_HIDDEN.store(true, Ordering::SeqCst);
    hide_visible_tray_windows();
}

/// Re-shows the taskbar only if this process was the one that hid it.
pub fn restore_native_taskbar() {
    if TASKBAR_HIDDEN.swap(false, Ordering::SeqCst) {
        show_tray_windows();
    }
}

/// Keeps the overlays pinned to their edges and nudges the native taskbar out
/// of sight again if Explorer (or the Win key) brings it back while we run.
pub fn start_shell_watcher() {
    if WATCHER_RUNNING.swap(true, Ordering::SeqCst) {
        return;
    }
    thread::spawn(|| {
        let mut tick: u32 = 0;
        while WATCHER_RUNNING.load(Ordering::SeqCst) {
            enforce_targets();
            if tick % TASKBAR_CHECK_EVERY == 0 && TASKBAR_HIDDEN.load(Ordering::SeqCst) {
                hide_visible_tray_windows();
            }
            tick = tick.wrapping_add(1);
            thread::sleep(LAYOUT_TICK);
        }
    });
}

/// Spawns a tiny copy of this executable that waits for our process to exit
/// (even when it is killed abruptly, e.g. by the Tauri dev watcher) and then
/// brings the native taskbar back.
pub fn spawn_taskbar_watchdog() {
    if WATCHDOG_SPAWNED.swap(true, Ordering::SeqCst) {
        return;
    }
    let Ok(exe) = std::env::current_exe() else {
        return;
    };
    let _ = Command::new(exe)
        .arg(WATCHDOG_FLAG)
        .arg(std::process::id().to_string())
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .creation_flags(CREATE_NO_WINDOW)
        .spawn();
}

/// Entry point used by `main()`: when launched as the watchdog, block until
/// the parent exits, restore the taskbar and return `true`.
pub fn handle_watchdog_mode() -> bool {
    let mut args = std::env::args().skip(1);
    if args.next().as_deref() != Some(WATCHDOG_FLAG) {
        return false;
    }
    if let Some(pid) = args.next().and_then(|value| value.parse::<u32>().ok()) {
        unsafe {
            let handle = OpenProcess(PROCESS_SYNCHRONIZE, 0, pid);
            if !handle.is_null() {
                WaitForSingleObject(handle, INFINITE);
                CloseHandle(handle);
            }
        }
    }
    show_tray_windows();
    true
}

/* -------------------------------------------------------------------------- */
/* AppBar work-area reservation                                               */
/* -------------------------------------------------------------------------- */

fn register_appbar(hwnd: HWND, edge: u32, rect: RECT) -> bool {
    if hwnd.is_null() {
        return false;
    }
    unsafe {
        let mut data = APPBARDATA {
            cbSize: size_of::<APPBARDATA>() as u32,
            hWnd: hwnd,
            uCallbackMessage: 0,
            uEdge: edge,
            rc: rect,
            lParam: 0,
        };
        if SHAppBarMessage(ABM_NEW, &mut data) == 0 {
            return false;
        }
        data.uEdge = edge;
        data.rc = rect;
        SHAppBarMessage(ABM_QUERYPOS, &mut data);
        data.uEdge = edge;
        SHAppBarMessage(ABM_SETPOS, &mut data);
        true
    }
}

/// Reserves a band along the top (top bar) and bottom (dock) edges of the
/// primary monitor so maximized windows stay clear of both overlays.
/// All values are physical pixels.
pub fn register_appbars(
    topbar_hwnd: isize,
    dock_hwnd: isize,
    screen_w: i32,
    screen_h: i32,
    top_h: i32,
    bottom_h: i32,
) {
    let top_rect = RECT {
        left: 0,
        top: 0,
        right: screen_w,
        bottom: top_h,
    };
    let bottom_rect = RECT {
        left: 0,
        top: screen_h - bottom_h,
        right: screen_w,
        bottom: screen_h,
    };

    register_appbar(topbar_hwnd as HWND, ABE_TOP, top_rect);
    register_appbar(dock_hwnd as HWND, ABE_BOTTOM, bottom_rect);
}

fn remove_appbar(handle: isize) {
    if handle == 0 {
        return;
    }
    unsafe {
        let mut data = APPBARDATA {
            cbSize: size_of::<APPBARDATA>() as u32,
            hWnd: handle as HWND,
            uCallbackMessage: 0,
            uEdge: 0,
            rc: RECT {
                left: 0,
                top: 0,
                right: 0,
                bottom: 0,
            },
            lParam: 0,
        };
        SHAppBarMessage(ABM_REMOVE, &mut data);
    }
}

fn remove_appbars() {
    for slot in [&TOPBAR_TARGET, &DOCK_TARGET] {
        if let Ok(mut guard) = slot.lock() {
            if let Some(target) = guard.take() {
                remove_appbar(target.hwnd);
            }
        }
    }
}

/* -------------------------------------------------------------------------- */
/* Dock click-through                                                         */
/* -------------------------------------------------------------------------- */

/// The dock overlay window is taller than the visible pill to leave room for
/// tooltips and the hover lift. Only the pill rectangle (physical screen
/// pixels) should capture the mouse; the rest of the window lets clicks pass
/// to whatever window is underneath. We poll the cursor because an ignored
/// window stops receiving mouse events entirely, so the webview cannot detect
/// re-entry by itself.
pub fn start_dock_clickthrough(
    dock: tauri::WebviewWindow,
    pill_left: i32,
    pill_top: i32,
    pill_right: i32,
    pill_bottom: i32,
) {
    if CLICKTHROUGH_RUNNING.swap(true, Ordering::SeqCst) {
        return;
    }
    PILL_LEFT.store(pill_left, Ordering::SeqCst);
    PILL_TOP.store(pill_top, Ordering::SeqCst);
    PILL_RIGHT.store(pill_right, Ordering::SeqCst);
    PILL_BOTTOM.store(pill_bottom, Ordering::SeqCst);

    let _ = dock.set_ignore_cursor_events(true);
    thread::spawn(move || {
        let mut interactive = false;
        while CLICKTHROUGH_RUNNING.load(Ordering::SeqCst) {
            let mut cursor = POINT { x: 0, y: 0 };
            let ok = unsafe { GetCursorPos(&mut cursor) } != 0;
            let inside = ok
                && cursor.x >= PILL_LEFT.load(Ordering::Relaxed)
                && cursor.x < PILL_RIGHT.load(Ordering::Relaxed)
                && cursor.y >= PILL_TOP.load(Ordering::Relaxed)
                && cursor.y < PILL_BOTTOM.load(Ordering::Relaxed);
            if inside != interactive {
                interactive = inside;
                let _ = dock.set_ignore_cursor_events(!inside);
            }
            thread::sleep(Duration::from_millis(25));
        }
    });
}

/// Perbarui batas horizontal pill dock (physical px) saat jumlah ikon berubah.
pub fn update_dock_pill_bounds(pill_left: i32, pill_right: i32) {
    PILL_LEFT.store(pill_left, Ordering::Relaxed);
    PILL_RIGHT.store(pill_right, Ordering::Relaxed);
}

/// Called when the app exits normally: give the work area and taskbar back.
pub fn shutdown() {
    CLICKTHROUGH_RUNNING.store(false, Ordering::SeqCst);
    WATCHER_RUNNING.store(false, Ordering::SeqCst);
    remove_appbars();
    restore_native_taskbar();
}

/* -------------------------------------------------------------------------- */
/* Dock actions                                                               */
/* -------------------------------------------------------------------------- */

fn shell_open(target: &str, args: Option<&str>) -> bool {
    let file = wide(target);
    let params = args.map(wide);
    let verb = wide("open");
    let result = unsafe {
        ShellExecuteW(
            std::ptr::null_mut(),
            verb.as_ptr(),
            file.as_ptr(),
            params.as_ref().map_or(std::ptr::null(), |p| p.as_ptr()),
            std::ptr::null(),
            SW_SHOWNORMAL,
        )
    };
    result as isize > 32
}

fn open_appsfolder(app_id: &str) -> bool {
    shell_open("explorer.exe", Some(&format!("shell:AppsFolder\\{app_id}")))
}

fn toggle_desktop() {
    unsafe {
        keybd_event(VK_LWIN as u8, 0, 0, 0);
        keybd_event(VK_D as u8, 0, 0, 0);
        keybd_event(VK_D as u8, 0, KEYEVENTF_KEYUP, 0);
        keybd_event(VK_LWIN as u8, 0, KEYEVENTF_KEYUP, 0);
    }
}

/// Launches the real Windows app / URI behind a dock item id.
pub fn launch_dock_app(id: &str) -> Result<(), String> {
    let ok = match id {
        "browser" => shell_open("https://www.google.com/", None),
        "calendar" => {
            shell_open("outlookcal:", None)
                || open_appsfolder(
                    "microsoft.windowscommunicationsapps_8wekyb3d8bbwe!microsoft.windowslive.calendar",
                )
                || open_appsfolder(
                    "Microsoft.OutlookForWindows_8wekyb3d8bbwe!Microsoft.OutlookforWindows",
                )
        }
        "files" => shell_open("explorer.exe", None),
        "store" => {
            shell_open("ms-windows-store:", None)
                || open_appsfolder("Microsoft.WindowsStore_8wekyb3d8bbwe!App")
        }
        "notes" => shell_open("notepad.exe", None),
        "tasks" => {
            open_appsfolder("Microsoft.Todos_8wekyb3d8bbwe!App") || shell_open("ms-todo:", None)
        }
        "terminal" => shell_open("wt.exe", None) || shell_open("powershell.exe", None),
        "settings" => {
            shell_open("ms-settings:", None)
                || open_appsfolder(
                    "windows.immersivecontrolpanel_cw5n1h2txyewy!microsoft.windows.immersivecontrolpanel",
                )
        }
        "chat" => {
            shell_open("whatsapp:", None)
                || open_appsfolder("5319275A.WhatsAppDesktop_cv1g1gvanyjgm!App")
        }
        "games" => {
            shell_open("steam:", None)
                || open_appsfolder("Microsoft.GamingApp_8wekyb3d8bbwe!Microsoft.Xbox.App")
        }
        "desktop" => {
            toggle_desktop();
            true
        }
        "trash" => shell_open("explorer.exe", Some("shell:RecycleBinFolder")),
        _ => false,
    };

    if ok {
        Ok(())
    } else {
        Err(format!("Could not open dock app '{id}'"))
    }
}

/// True when at least one File Explorer folder window is visible.
pub fn has_open_explorer_window() -> bool {
    unsafe extern "system" fn inspect(hwnd: HWND, lparam: LPARAM) -> i32 {
        if IsWindowVisible(hwnd) == 0 {
            return 1;
        }
        let mut buf = [0u16; 64];
        let len = GetClassNameW(hwnd, buf.as_mut_ptr(), buf.len() as i32);
        if len > 0 && String::from_utf16_lossy(&buf[..len as usize]) == "CabinetWClass" {
            *(lparam as *mut bool) = true;
            return 0;
        }
        1
    }

    let mut found = false;
    unsafe {
        EnumWindows(Some(inspect), &mut found as *mut bool as LPARAM);
    }
    found
}

/* -------------------------------------------------------------------------- */
/* Power                                                                      */
/* -------------------------------------------------------------------------- */

/// Native confirmation dialog shown by the top bar power button.
pub fn confirm_quit() -> bool {
    let text = wide("Keluar dari Pavilion Space?\nTaskbar Windows akan ditampilkan kembali.");
    let caption = wide("Pavilion Space");
    let result = unsafe {
        MessageBoxW(
            std::ptr::null_mut(),
            text.as_ptr(),
            caption.as_ptr(),
            MB_OKCANCEL | MB_ICONQUESTION | MB_SETFOREGROUND | MB_TOPMOST,
        )
    };
    result == IDOK
}
