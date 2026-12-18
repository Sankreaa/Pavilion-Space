//! Win32 integration for Pavilion Space:
//! - replacing the native Windows taskbar (hide + watchdog restore on crash)
//! - reserving screen edges through the AppBar API
//! - keeping always-on-top overlays pinned across primary & secondary monitors
//! - smooth auto-hide + click-through + fullscreen pause
//! - launching system tools, closing windows, quit confirmation

use std::ffi::OsStr;
use std::mem::size_of;
use std::os::windows::ffi::OsStrExt;
use std::os::windows::process::CommandExt;
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicBool, AtomicI32, Ordering};
use std::sync::Mutex;
use std::thread;
use std::time::{Duration, Instant};

use tauri::Emitter;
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
    EnumWindows, GetClassNameW, GetCursorPos, GetForegroundWindow, GetWindowRect,
    GetWindowThreadProcessId, IsWindow, IsWindowVisible, MessageBoxW, PostMessageW, SetWindowPos,
    ShowWindow, IDOK, MB_ICONQUESTION, MB_OKCANCEL, MB_SETFOREGROUND, MB_TOPMOST, SWP_NOACTIVATE,
    SWP_NOZORDER, SW_HIDE, SW_SHOWNOACTIVATE, SW_SHOWNORMAL, WM_CLOSE,
};

const WATCHDOG_FLAG: &str = "--pavilion-restore-taskbar-watchdog";

const LAYOUT_TICK: Duration = Duration::from_millis(120);
const TASKBAR_CHECK_EVERY: u32 = 6;
const DOCK_HIDE_DELAY: Duration = Duration::from_millis(420);
const DOCK_TRIGGER_EDGE_PX: i32 = 4;

static TASKBAR_HIDDEN: AtomicBool = AtomicBool::new(false);
static WATCHER_RUNNING: AtomicBool = AtomicBool::new(false);
static WATCHDOG_SPAWNED: AtomicBool = AtomicBool::new(false);
static CLICKTHROUGH_RUNNING: AtomicBool = AtomicBool::new(false);
static DOCK_AUTOHIDE: AtomicBool = AtomicBool::new(true);
static DOCK_VISIBLE: AtomicBool = AtomicBool::new(true);
static DOCK_MENU_OPEN: AtomicBool = AtomicBool::new(false);
static FULLSCREEN_ACTIVE: AtomicBool = AtomicBool::new(false);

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
static EXTRA_TOPBARS: Mutex<Vec<OverlayTarget>> = Mutex::new(Vec::new());

#[inline]
fn wide(text: &str) -> Vec<u16> {
    OsStr::new(text).encode_wide().chain(std::iter::once(0)).collect()
}

/// Zero-allocation comparison between a Win32 UTF-16 buffer and an ASCII literal.
#[inline]
fn utf16_eq_ascii(slice: &[u16], ascii: &str) -> bool {
    let bytes = ascii.as_bytes();
    slice.len() == bytes.len()
        && slice
            .iter()
            .zip(bytes.iter())
            .all(|(&w, &b)| w == b as u16)
}

pub fn should_replace_taskbar() -> bool {
    !matches!(
        std::env::var("PAVILION_KEEP_TASKBAR").ok().as_deref(),
        Some("1") | Some("true") | Some("yes")
    )
}

pub fn init_autohide_dock() -> bool {
    let enabled = !matches!(
        std::env::var("PAVILION_DOCK_AUTOHIDE").ok().as_deref(),
        Some("0") | Some("false") | Some("no")
    );
    DOCK_AUTOHIDE.store(enabled, Ordering::SeqCst);
    enabled
}

#[inline]
pub fn is_autohide_dock() -> bool {
    DOCK_AUTOHIDE.load(Ordering::Relaxed)
}

pub fn set_autohide_dock(enabled: bool) {
    DOCK_AUTOHIDE.store(enabled, Ordering::SeqCst);
    if !enabled {
        DOCK_VISIBLE.store(true, Ordering::SeqCst);
    }
}

#[inline]
pub fn is_dock_visible() -> bool {
    DOCK_VISIBLE.load(Ordering::Relaxed)
}

#[inline]
pub fn set_dock_menu_open(open: bool) {
    DOCK_MENU_OPEN.store(open, Ordering::SeqCst);
}

/* -------------------------------------------------------------------------- */
/* Overlay geometry                                                           */
/* -------------------------------------------------------------------------- */

#[inline]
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

pub fn add_secondary_topbar(hwnd: isize, x: i32, y: i32, width: i32, height: i32) {
    let target = OverlayTarget {
        hwnd,
        x,
        y,
        width,
        height,
    };
    if let Ok(mut guard) = EXTRA_TOPBARS.lock() {
        guard.push(target);
    }
    move_window(&target);
}

/// Temporarily expands/collapses the calling top bar (primary or secondary monitor) for popovers.
pub fn set_topbar_height_for_hwnd(hwnd: isize, height_phys: i32) {
    let clamped = height_phys.max(1);
    if let Ok(mut guard) = TOPBAR_TARGET.lock() {
        if let Some(target) = guard.as_mut() {
            if hwnd == 0 || target.hwnd == hwnd {
                target.height = clamped;
                let copy = *target;
                drop(guard);
                move_window(&copy);
                return;
            }
        }
    }
    if hwnd != 0 {
        if let Ok(mut guard) = EXTRA_TOPBARS.lock() {
            if let Some(target) = guard.iter_mut().find(|t| t.hwnd == hwnd) {
                target.height = clamped;
                let copy = *target;
                drop(guard);
                move_window(&copy);
            }
        }
    }
}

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

fn enforce_one(target: &OverlayTarget) {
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
        move_window(target);
    }
}

fn enforce_targets() {
    if !FULLSCREEN_ACTIVE.load(Ordering::Relaxed) {
        if let Ok(guard) = TOPBAR_TARGET.lock() {
            if let Some(target) = *guard {
                enforce_one(&target);
            }
        }
    }
    if let Ok(guard) = DOCK_TARGET.lock() {
        if let Some(target) = *guard {
            enforce_one(&target);
        }
    }
    if let Ok(guard) = EXTRA_TOPBARS.lock() {
        for target in guard.iter() {
            enforce_one(target);
        }
    }
}

/* -------------------------------------------------------------------------- */
/* Fullscreen detection (Game & Video Mode)                                   */
/* -------------------------------------------------------------------------- */

pub fn is_foreground_fullscreen(mon_x: i32, mon_y: i32, mon_w: i32, mon_h: i32) -> bool {
    unsafe {
        let hwnd = GetForegroundWindow();
        if hwnd.is_null() {
            return false;
        }
        let mut pid: u32 = 0;
        GetWindowThreadProcessId(hwnd, &mut pid);
        if pid == 0 || pid == std::process::id() {
            return false;
        }

        let mut class_buf = [0u16; 32];
        let len = GetClassNameW(hwnd, class_buf.as_mut_ptr(), class_buf.len() as i32);
        if len > 0 {
            let slice = &class_buf[..len as usize];
            if utf16_eq_ascii(slice, "Progman")
                || utf16_eq_ascii(slice, "WorkerW")
                || utf16_eq_ascii(slice, "Shell_TrayWnd")
            {
                return false;
            }
        }

        let mut rect = RECT {
            left: 0,
            top: 0,
            right: 0,
            bottom: 0,
        };
        if GetWindowRect(hwnd, &mut rect) == 0 {
            return false;
        }

        rect.left <= mon_x
            && rect.top <= mon_y
            && rect.right >= mon_x + mon_w
            && rect.bottom >= mon_y + mon_h
    }
}

pub fn set_fullscreen_active(active: bool) {
    let prev = FULLSCREEN_ACTIVE.swap(active, Ordering::SeqCst);
    if prev == active {
        return;
    }
    if let Ok(guard) = TOPBAR_TARGET.lock() {
        if let Some(target) = *guard {
            if target.hwnd != 0 {
                unsafe {
                    ShowWindow(
                        target.hwnd as HWND,
                        if active { SW_HIDE } else { SW_SHOWNOACTIVATE },
                    );
                }
            }
        }
    }
}

/* -------------------------------------------------------------------------- */
/* Native taskbar replacement                                                 */
/* -------------------------------------------------------------------------- */

fn tray_windows() -> Vec<HWND> {
    unsafe extern "system" fn collect(hwnd: HWND, lparam: LPARAM) -> i32 {
        let mut buf = [0u16; 32];
        let len = GetClassNameW(hwnd, buf.as_mut_ptr(), buf.len() as i32);
        if len > 0 {
            let slice = &buf[..len as usize];
            if utf16_eq_ascii(slice, "Shell_TrayWnd")
                || utf16_eq_ascii(slice, "Shell_SecondaryTrayWnd")
            {
                let list = &mut *(lparam as *mut Vec<HWND>);
                list.push(hwnd);
            }
        }
        1
    }

    let mut list: Vec<HWND> = Vec::with_capacity(4);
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

pub fn restore_native_taskbar() {
    if TASKBAR_HIDDEN.swap(false, Ordering::SeqCst) {
        show_tray_windows();
    }
}

pub fn start_shell_watcher() {
    if WATCHER_RUNNING.swap(true, Ordering::SeqCst) {
        return;
    }
    thread::spawn(|| {
        let mut tick: u32 = 0;
        while WATCHER_RUNNING.load(Ordering::Relaxed) {
            enforce_targets();
            if tick % TASKBAR_CHECK_EVERY == 0 && TASKBAR_HIDDEN.load(Ordering::Relaxed) {
                hide_visible_tray_windows();
            }
            tick = tick.wrapping_add(1);
            thread::sleep(LAYOUT_TICK);
        }
    });
}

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

pub fn register_appbars(
    topbar_hwnd: isize,
    dock_hwnd: isize,
    screen_w: i32,
    screen_h: i32,
    top_h: i32,
    bottom_h: i32,
) {
    if top_h > 0 {
        let top_rect = RECT {
            left: 0,
            top: 0,
            right: screen_w,
            bottom: top_h,
        };
        register_appbar(topbar_hwnd as HWND, ABE_TOP, top_rect);
    }
    if bottom_h > 0 {
        let bottom_rect = RECT {
            left: 0,
            top: screen_h - bottom_h,
            right: screen_w,
            bottom: screen_h,
        };
        register_appbar(dock_hwnd as HWND, ABE_BOTTOM, bottom_rect);
    }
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
/* Dock click-through & auto-hide                                             */
/* -------------------------------------------------------------------------- */

pub fn start_dock_clickthrough(
    dock: tauri::WebviewWindow,
    pill_left: i32,
    pill_top: i32,
    pill_right: i32,
    pill_bottom: i32,
    screen_bottom: i32,
) {
    if CLICKTHROUGH_RUNNING.swap(true, Ordering::SeqCst) {
        return;
    }
    PILL_LEFT.store(pill_left, Ordering::SeqCst);
    PILL_TOP.store(pill_top, Ordering::SeqCst);
    PILL_RIGHT.store(pill_right, Ordering::SeqCst);
    PILL_BOTTOM.store(pill_bottom, Ordering::SeqCst);

    let initial_visible = !is_autohide_dock();
    DOCK_VISIBLE.store(initial_visible, Ordering::SeqCst);
    let _ = dock.emit("pavilion://dock-visibility", initial_visible);
    let _ = dock.set_ignore_cursor_events(true);

    thread::spawn(move || {
        let mut visible = initial_visible;
        let mut interactive = false;
        let mut leave_since: Option<Instant> = None;

        while CLICKTHROUGH_RUNNING.load(Ordering::Relaxed) {
            let fullscreen = FULLSCREEN_ACTIVE.load(Ordering::Relaxed);
            let autohide = DOCK_AUTOHIDE.load(Ordering::Relaxed);
            let menu_open = DOCK_MENU_OPEN.load(Ordering::Relaxed);

            let mut cursor = POINT { x: 0, y: 0 };
            let ok = unsafe { GetCursorPos(&mut cursor) } != 0;

            let left = PILL_LEFT.load(Ordering::Relaxed);
            let right = PILL_RIGHT.load(Ordering::Relaxed);
            let top = PILL_TOP.load(Ordering::Relaxed);
            let bottom = PILL_BOTTOM.load(Ordering::Relaxed);

            let inside_pill =
                ok && cursor.x >= left && cursor.x < right && cursor.y >= top && cursor.y < bottom;

            if fullscreen {
                if visible {
                    visible = false;
                    leave_since = None;
                    DOCK_VISIBLE.store(false, Ordering::Relaxed);
                    let _ = dock.emit("pavilion://dock-visibility", false);
                }
            } else if !autohide {
                if !visible {
                    visible = true;
                    leave_since = None;
                    DOCK_VISIBLE.store(true, Ordering::Relaxed);
                    let _ = dock.emit("pavilion://dock-visibility", true);
                }
            } else if menu_open {
                leave_since = None;
                if !visible {
                    visible = true;
                    DOCK_VISIBLE.store(true, Ordering::Relaxed);
                    let _ = dock.emit("pavilion://dock-visibility", true);
                }
            } else {
                let at_bottom_edge = ok && cursor.y >= screen_bottom - DOCK_TRIGGER_EDGE_PX;
                let near_pill = ok
                    && cursor.x >= left - 18
                    && cursor.x < right + 18
                    && cursor.y >= top - 16
                    && cursor.y <= screen_bottom;

                if !visible {
                    if at_bottom_edge {
                        visible = true;
                        leave_since = None;
                        DOCK_VISIBLE.store(true, Ordering::Relaxed);
                        let _ = dock.emit("pavilion://dock-visibility", true);
                    }
                } else if near_pill || at_bottom_edge {
                    leave_since = None;
                } else {
                    let started = *leave_since.get_or_insert_with(Instant::now);
                    if started.elapsed() >= DOCK_HIDE_DELAY {
                        visible = false;
                        leave_since = None;
                        DOCK_VISIBLE.store(false, Ordering::Relaxed);
                        let _ = dock.emit("pavilion://dock-visibility", false);
                    }
                }
            }

            let should_interact = !fullscreen && visible && (inside_pill || menu_open);
            if should_interact != interactive {
                interactive = should_interact;
                let _ = dock.set_ignore_cursor_events(!should_interact);
            }

            thread::sleep(Duration::from_millis(25));
        }
    });
}

#[inline]
pub fn update_dock_pill_bounds(pill_left: i32, pill_right: i32) {
    PILL_LEFT.store(pill_left, Ordering::Relaxed);
    PILL_RIGHT.store(pill_right, Ordering::Relaxed);
}

pub fn shutdown() {
    CLICKTHROUGH_RUNNING.store(false, Ordering::SeqCst);
    WATCHER_RUNNING.store(false, Ordering::SeqCst);
    remove_appbars();
    restore_native_taskbar();
}

/* -------------------------------------------------------------------------- */
/* Dock & System actions                                                      */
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

pub fn close_window(hwnd: isize) -> Result<(), String> {
    if hwnd == 0 {
        return Err("Invalid window handle".to_string());
    }
    let handle = hwnd as HWND;
    unsafe {
        if IsWindow(handle) == 0 {
            return Err("Window no longer exists".to_string());
        }
        PostMessageW(handle, WM_CLOSE, 0, 0);
    }
    Ok(())
}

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
        "wifi-settings" => shell_open("ms-settings:network-wifi", None),
        "bluetooth-settings" => shell_open("ms-settings:bluetooth", None),
        "display-settings" => shell_open("ms-settings:display", None),
        "sound-settings" => shell_open("ms-settings:sound", None),
        "lock" => shell_open("rundll32.exe", Some("user32.dll,LockWorkStation")),
        "taskmgr" => shell_open("taskmgr.exe", None),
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

pub fn has_open_explorer_window() -> bool {
    unsafe extern "system" fn inspect(hwnd: HWND, lparam: LPARAM) -> i32 {
        if IsWindowVisible(hwnd) == 0 {
            return 1;
        }
        let mut buf = [0u16; 32];
        let len = GetClassNameW(hwnd, buf.as_mut_ptr(), buf.len() as i32);
        if len > 0 && utf16_eq_ascii(&buf[..len as usize], "CabinetWClass") {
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
