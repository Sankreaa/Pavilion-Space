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
use std::sync::atomic::{AtomicU32, AtomicBool, AtomicI32, Ordering};
use std::sync::{Mutex, OnceLock};
use std::thread;
use std::time::{Duration, Instant};

use tauri::Emitter;
use windows::Win32::System::Com::{CoInitializeEx, CoUninitialize, COINIT_APARTMENTTHREADED};
use windows_sys::Win32::Foundation::{CloseHandle, HWND, LPARAM, LRESULT, POINT, RECT, WPARAM};
use windows_sys::Win32::Graphics::Gdi::{GetMonitorInfoW, MonitorFromPoint, MONITORINFO, MONITOR_DEFAULTTONEAREST};
use windows_sys::Win32::System::Threading::{
    GetCurrentThreadId, OpenProcess, WaitForSingleObject, CREATE_NO_WINDOW, INFINITE, PROCESS_SYNCHRONIZE,
};
use windows_sys::Win32::UI::Input::KeyboardAndMouse::{
    keybd_event, SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYEVENTF_EXTENDEDKEY, KEYEVENTF_KEYUP, VK_D, VK_LWIN, VK_N, VK_RWIN, VK_V,
};
use windows_sys::Win32::UI::Accessibility::{SetWinEventHook, HWINEVENTHOOK};
use windows_sys::Win32::UI::Shell::{
    ShellExecuteW, SHAppBarMessage, ABE_BOTTOM, ABE_TOP, ABM_NEW, ABM_QUERYPOS, ABM_REMOVE,
    ABM_SETPOS, APPBARDATA,
};
use windows_sys::Win32::UI::WindowsAndMessaging::{
    DispatchMessageW, EnumWindows, GetClassNameW, GetCursorPos, GetForegroundWindow, GetMessageW,
    GetWindowLongW, GetWindowRect, GetWindowThreadProcessId, IsIconic, IsWindow, IsWindowVisible,
    IsZoomed, MessageBoxW, PostMessageW, SetLayeredWindowAttributes, SetWindowLongW, SetWindowPos,
    ShowWindow, ShowWindowAsync, TranslateMessage, EVENT_OBJECT_CREATE,
    EVENT_OBJECT_LOCATIONCHANGE, EVENT_OBJECT_SHOW, EVENT_SYSTEM_FOREGROUND, GWL_EXSTYLE,
    GWL_STYLE, HWND_BOTTOM, HWND_TOPMOST, IDOK, LWA_ALPHA, MB_ICONQUESTION, MB_OKCANCEL,
    MB_SETFOREGROUND, MB_TOPMOST, MSG, SPI_GETWORKAREA, SWP_HIDEWINDOW, SWP_NOACTIVATE,
    SWP_NOMOVE, SWP_NOSIZE, SWP_NOZORDER, SWP_SHOWWINDOW, SW_HIDE, WINEVENT_OUTOFCONTEXT,
    WINEVENT_SKIPOWNPROCESS, WS_CAPTION, WS_EX_LAYERED, WS_EX_TOOLWINDOW, WS_THICKFRAME, SW_MAXIMIZE, SW_RESTORE,
    CallNextHookEx, PostThreadMessageW, SetWindowsHookExW, UnhookWindowsHookEx, HHOOK,
    KBDLLHOOKSTRUCT, LLKHF_INJECTED, SW_SHOWNOACTIVATE, SW_SHOWNORMAL, SystemParametersInfoW,
    WH_KEYBOARD_LL, WM_CLOSE, WM_KEYDOWN, WM_KEYUP, WM_QUIT, WM_SYSKEYDOWN, WM_SYSKEYUP,
};

#[link(name = "dwmapi")]
extern "system" {
    fn DwmGetWindowAttribute(
        hwnd: HWND,
        dw_attribute: u32,
        pv_attribute: *mut std::ffi::c_void,
        cb_attribute: u32,
    ) -> i32;
}

const DWMWA_CLOAKED: u32 = 14;

unsafe fn is_window_cloaked(hwnd: HWND) -> bool {
    let mut cloaked: u32 = 0;
    let hr = DwmGetWindowAttribute(
        hwnd,
        DWMWA_CLOAKED,
        (&mut cloaked as *mut u32).cast(),
        size_of::<u32>() as u32,
    );
    hr == 0 && cloaked != 0
}

const WATCHDOG_FLAG: &str = "--pavilion-restore-taskbar-watchdog";

const LAYOUT_TICK: Duration = Duration::from_millis(1500);
const TASKBAR_CHECK_EVERY: u32 = 1;
const DOCK_HIDE_DELAY: Duration = Duration::from_millis(420);
const DOCK_TRIGGER_EDGE_PX: i32 = 4;

static TASKBAR_HIDDEN: AtomicBool = AtomicBool::new(false);
static WATCHER_RUNNING: AtomicBool = AtomicBool::new(false);
static TASKBAR_HOOK_RUNNING: AtomicBool = AtomicBool::new(false);
static WATCHDOG_SPAWNED: AtomicBool = AtomicBool::new(false);
static CLICKTHROUGH_RUNNING: AtomicBool = AtomicBool::new(false);
static DOCK_AUTOHIDE: AtomicBool = AtomicBool::new(true);
static DOCK_SHOW_DELAY_MS: AtomicU32 = AtomicU32::new(0);
static DOCK_HIDE_DELAY_MS: AtomicU32 = AtomicU32::new(420);
// 0 = Hover Edge (auto-hide), 1 = Smart Dodge (hide only when window overlaps/maximized), 2 = Always Visible
static DOCK_TRIGGER_MODE: AtomicU32 = AtomicU32::new(0);
static DOCK_FOLLOW_CURSOR: AtomicBool = AtomicBool::new(false);
static DOCK_SCREEN_BOTTOM: AtomicI32 = AtomicI32::new(0);
static TOPBAR_TABBED_HIDE: AtomicBool = AtomicBool::new(false);
static TOPBAR_PEEKING: AtomicBool = AtomicBool::new(false);
static TOPBAR_EXPANDED: AtomicBool = AtomicBool::new(false);
static TOPBAR_HIDDEN_ACTUAL: AtomicBool = AtomicBool::new(false);

pub fn set_dock_show_delay_ms(ms: u32) -> u32 {
    let clamped = ms.min(500);
    DOCK_SHOW_DELAY_MS.store(clamped, Ordering::Relaxed);
    clamped
}

pub fn set_dock_hide_delay_ms(ms: u32) -> u32 {
    let clamped = ms.clamp(150, 1500);
    DOCK_HIDE_DELAY_MS.store(clamped, Ordering::Relaxed);
    clamped
}

pub fn set_dock_trigger_mode(mode: u32) -> u32 {
    let clamped = mode.min(2);
    DOCK_TRIGGER_MODE.store(clamped, Ordering::Relaxed);
    clamped
}

unsafe fn foreground_overlaps_dock(dock_top: i32, dock_bottom: i32, mon_left: i32, mon_right: i32) -> bool {
    let fg = GetForegroundWindow();
    if fg.is_null() || IsWindow(fg) == 0 || IsWindowVisible(fg) == 0 || IsIconic(fg) != 0 {
        return false;
    }
    let mut pid: u32 = 0;
    GetWindowThreadProcessId(fg, &mut pid);
    if pid == 0 || pid == std::process::id() {
        return false;
    }
    let mut cls = [0u16; 64];
    let clen = GetClassNameW(fg, cls.as_mut_ptr(), cls.len() as i32);
    if clen > 0 {
        let name = String::from_utf16_lossy(&cls[..clen as usize]);
        if name == "Progman" || name == "WorkerW" || name == "Shell_TrayWnd" || name == "Shell_SecondaryTrayWnd" {
            return false;
        }
    }
    let mut r: RECT = std::mem::zeroed();
    if GetWindowRect(fg, &mut r) == 0 {
        return false;
    }
    let horiz_overlap = r.right > mon_left + 4 && r.left < mon_right - 4;
    if !horiz_overlap {
        return false;
    }
    if IsZoomed(fg) != 0 {
        return true;
    }
    r.bottom >= dock_top && r.top <= dock_bottom
}

pub fn set_dock_follow_cursor(enabled: bool) -> bool {
    DOCK_FOLLOW_CURSOR.store(enabled, Ordering::Relaxed);
    enabled
}

pub fn is_native_taskbar_hidden() -> bool {
    TASKBAR_HIDDEN.load(Ordering::Relaxed)
}

pub fn set_native_taskbar_hidden(hidden: bool) -> bool {
    if hidden {
        hide_native_taskbar();
    } else {
        restore_native_taskbar();
    }
    TASKBAR_HIDDEN.load(Ordering::Relaxed)
}
static DOCK_VISIBLE: AtomicBool = AtomicBool::new(true);
static DOCK_MENU_OPEN: AtomicBool = AtomicBool::new(false);
static START_MENU_OPEN: AtomicBool = AtomicBool::new(false);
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
#[derive(Clone, Copy)]
struct SecondaryTopbar {
    target: OverlayTarget,
    mon_h: i32,
    hidden: bool,
}

static EXTRA_TOPBARS: Mutex<Vec<SecondaryTopbar>> = Mutex::new(Vec::new());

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

static DOCK_PEEK_UNTIL: Mutex<Option<Instant>> = Mutex::new(None);

/// Temporarily pops the Auto-Hide Dock up (e.g., to catch a Genie minimize animation).
pub fn peek_dock(duration_ms: u64) {
    if let Ok(mut guard) = DOCK_PEEK_UNTIL.lock() {
        *guard = Some(Instant::now() + Duration::from_millis(duration_ms));
    }
}

fn is_dock_peeking() -> bool {
    if let Ok(mut guard) = DOCK_PEEK_UNTIL.lock() {
        if let Some(until) = *guard {
            if Instant::now() < until {
                return true;
            }
            *guard = None;
        }
    }
    false
}

pub fn set_dock_menu_open(open: bool) {
    DOCK_MENU_OPEN.store(open, Ordering::SeqCst);
}

pub fn set_start_menu_open(open: bool) {
    START_MENU_OPEN.store(open, Ordering::SeqCst);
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

pub fn add_secondary_topbar(hwnd: isize, x: i32, y: i32, width: i32, mon_h: i32, height: i32) {
    let target = OverlayTarget {
        hwnd,
        x,
        y,
        width,
        height,
    };
    if let Ok(mut guard) = EXTRA_TOPBARS.lock() {
        guard.push(SecondaryTopbar {
            target,
            mon_h,
            hidden: false,
        });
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
            if let Some(sec) = guard.iter_mut().find(|s| s.target.hwnd == hwnd) {
                sec.target.height = clamped;
                let copy = sec.target;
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

/// Returns the physical screen coordinates of the dock's horizontal center & bottom edge.
pub fn dock_rect() -> Option<(i32, i32, i32, i32)> {
    if let Ok(guard) = DOCK_TARGET.lock() {
        if let Some(target) = guard.as_ref() {
            return Some((target.x, target.y, target.width, target.height));
        }
    }
    None
}

pub fn dock_center_point() -> (i32, i32) {
    if let Ok(guard) = DOCK_TARGET.lock() {
        if let Some(target) = guard.as_ref() {
            return (target.x + target.width / 2, target.y + target.height - 28);
        }
    }
    (960, 1040)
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
        for sec in guard.iter() {
            if !sec.hidden {
                enforce_one(&sec.target);
            }
        }
    }
}

/* -------------------------------------------------------------------------- */
/* Fullscreen detection (Game & Video Mode)                                   */
/* -------------------------------------------------------------------------- */

pub fn is_foreground_fullscreen(mon_x: i32, mon_y: i32, mon_w: i32, mon_h: i32) -> bool {
    unsafe {
        let hwnd = GetForegroundWindow();
        is_window_fullscreen_on_rect(hwnd, mon_x, mon_y, mon_w, mon_h)
    }
}

fn sync_topbar_visibility() {
    let should_hide = FULLSCREEN_ACTIVE.load(Ordering::Relaxed)
        || (TOPBAR_TABBED_HIDE.load(Ordering::Relaxed)
            && !TOPBAR_PEEKING.load(Ordering::Relaxed)
            && !TOPBAR_EXPANDED.load(Ordering::Relaxed));
    let prev = TOPBAR_HIDDEN_ACTUAL.swap(should_hide, Ordering::SeqCst);
    if prev == should_hide {
        return;
    }
    if let Ok(guard) = TOPBAR_TARGET.lock() {
        if let Some(target) = *guard {
            if target.hwnd != 0 {
                unsafe {
                    ShowWindowAsync(
                        target.hwnd as HWND,
                        if should_hide { SW_HIDE } else { SW_SHOWNOACTIVATE },
                    );
                }
            }
        }
    }
}

pub fn set_topbar_tabbed_hide(hide: bool) {
    let prev = TOPBAR_TABBED_HIDE.swap(hide, Ordering::SeqCst);
    if !hide {
        TOPBAR_PEEKING.store(false, Ordering::SeqCst);
    }
    if prev != hide {
        sync_topbar_visibility();
    }
}

pub fn set_topbar_expanded_flag(expanded: bool) {
    let prev = TOPBAR_EXPANDED.swap(expanded, Ordering::SeqCst);
    if prev != expanded {
        sync_topbar_visibility();
    }
}

pub fn set_fullscreen_active(active: bool) {
    let prev = FULLSCREEN_ACTIVE.swap(active, Ordering::SeqCst);
    if prev == active {
        return;
    }
    sync_topbar_visibility();
}

/// Checks fullscreen state independently for every secondary monitor and hides/shows only that monitor's Top Bar.

fn is_window_fullscreen_on_rect(hwnd: HWND, mon_x: i32, mon_y: i32, mon_w: i32, mon_h: i32) -> bool {
    unsafe {
        if hwnd.is_null()
            || IsWindow(hwnd) == 0
            || IsWindowVisible(hwnd) == 0
            || IsIconic(hwnd) != 0
            || is_window_cloaked(hwnd)
        {
            return false;
        }
        let mut pid: u32 = 0;
        GetWindowThreadProcessId(hwnd, &mut pid);
        if pid == 0 || pid == std::process::id() {
            return false;
        }

        // Never misclassify a maximized window whose titlebar Pavilion merged
        if crate::taskbar::is_merged_hwnd(hwnd as isize) {
            return false;
        }

        let ex_style = GetWindowLongW(hwnd, GWL_EXSTYLE) as u32;
        if (ex_style & WS_EX_TOOLWINDOW) != 0 {
            return false;
        }

        let mut class_buf = [0u16; 32];
        let len = GetClassNameW(hwnd, class_buf.as_mut_ptr(), class_buf.len() as i32);
        if len > 0 {
            let slice = &class_buf[..len as usize];
            if utf16_eq_ascii(slice, "Progman")
                || utf16_eq_ascii(slice, "WorkerW")
                || utf16_eq_ascii(slice, "Shell_TrayWnd")
                || utf16_eq_ascii(slice, "Shell_SecondaryTrayWnd")
            {
                return false;
            }
        }

        let style = GetWindowLongW(hwnd, GWL_STYLE) as u32;
        // Normal maximized windows (including custom-titlebar apps like File Explorer, Chrome, VS Code)
        // retain WS_CAPTION and/or WS_THICKFRAME; true F11/DirectX fullscreen strips both.
        if IsZoomed(hwnd) != 0 && ((style & WS_CAPTION) == WS_CAPTION || (style & WS_THICKFRAME) != 0) {
            return false;
        }

        let mut rect = RECT { left: 0, top: 0, right: 0, bottom: 0 };
        if GetWindowRect(hwnd, &mut rect) == 0 {
            return false;
        }

        rect.left <= mon_x + 2
            && rect.top <= mon_y + 2
            && rect.right >= mon_x + mon_w - 2
            && rect.bottom >= mon_y + mon_h - 2
    }
}

/// Checks whether ANY visible top-level window is currently fullscreen on the given monitor rect,
/// even if the user clicked another monitor (keeps secondary Top Bar hidden over unfocused fullscreen video).
pub fn has_fullscreen_window_on_monitor(mon_x: i32, mon_y: i32, mon_w: i32, mon_h: i32) -> bool {
    struct Probe {
        mon_x: i32,
        mon_y: i32,
        mon_w: i32,
        mon_h: i32,
        found: bool,
    }
    unsafe extern "system" fn check(hwnd: HWND, lparam: LPARAM) -> i32 {
        let probe = &mut *(lparam as *mut Probe);
        if is_window_fullscreen_on_rect(hwnd, probe.mon_x, probe.mon_y, probe.mon_w, probe.mon_h) {
            probe.found = true;
            return 0; // stop enumeration early
        }
        1
    }
    let mut probe = Probe { mon_x, mon_y, mon_w, mon_h, found: false };
    unsafe {
        EnumWindows(Some(check), &mut probe as *mut Probe as LPARAM);
    }
    probe.found
}

/// Returns true if the primary monitor OR any secondary monitor has an active fullscreen window.
pub fn is_any_monitor_fullscreen(mon_x: i32, mon_y: i32, mon_w: i32, mon_h: i32) -> bool {
    if is_foreground_fullscreen(mon_x, mon_y, mon_w, mon_h) {
        return true;
    }
    if let Ok(guard) = EXTRA_TOPBARS.lock() {
        for sec in guard.iter() {
            if sec.hidden
                || has_fullscreen_window_on_monitor(
                    sec.target.x,
                    sec.target.y,
                    sec.target.width,
                    sec.mon_h,
                )
            {
                return true;
            }
        }
    }
    false
}

pub fn sync_secondary_fullscreen() {
    if let Ok(mut guard) = EXTRA_TOPBARS.lock() {
        for sec in guard.iter_mut() {
            if sec.target.hwnd == 0 {
                continue;
            }
            let fs_here = has_fullscreen_window_on_monitor(
                sec.target.x,
                sec.target.y,
                sec.target.width,
                sec.mon_h,
            );
            if fs_here != sec.hidden {
                sec.hidden = fs_here;
                unsafe {
                    ShowWindowAsync(
                        sec.target.hwnd as HWND,
                        if fs_here { SW_HIDE } else { SW_SHOWNOACTIVATE },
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

fn is_tray_class(hwnd: HWND) -> bool {
    if hwnd.is_null() {
        return false;
    }
    let mut buf = [0u16; 32];
    let len = unsafe { GetClassNameW(hwnd, buf.as_mut_ptr(), buf.len() as i32) };
    if len <= 0 {
        return false;
    }
    let slice = &buf[..len as usize];
    utf16_eq_ascii(slice, "Shell_TrayWnd") || utf16_eq_ascii(slice, "Shell_SecondaryTrayWnd")
}

/// Hard-hides a native Windows taskbar HWND with 0% layered opacity + SW_HIDE + SWP_HIDEWINDOW
/// so even a 1-frame Windows force-show (Win key, fullscreen exit, explorer restart) is 100% invisible.
fn suppress_tray_hwnd(hwnd: HWND) {
    unsafe {
        if IsWindow(hwnd) == 0 {
            return;
        }
        let ex = GetWindowLongW(hwnd, GWL_EXSTYLE) as u32;
        if (ex & WS_EX_LAYERED) == 0 {
            SetWindowLongW(hwnd, GWL_EXSTYLE, (ex | WS_EX_LAYERED) as i32);
        }
        SetLayeredWindowAttributes(hwnd, 0, 0, LWA_ALPHA);
        ShowWindow(hwnd, SW_HIDE);
        SetWindowPos(
            hwnd,
            HWND_BOTTOM,
            0,
            0,
            0,
            0,
            SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_HIDEWINDOW,
        );
    }
}

fn hide_visible_tray_windows() {
    for hwnd in tray_windows() {
        unsafe {
            let ex = GetWindowLongW(hwnd, GWL_EXSTYLE) as u32;
            if IsWindowVisible(hwnd) != 0 || (ex & WS_EX_LAYERED) == 0 {
                suppress_tray_hwnd(hwnd);
            }
        }
    }
}

fn show_tray_windows() {
    for hwnd in tray_windows() {
        if unsafe { IsWindow(hwnd) } != 0 {
            unsafe {
                let ex = GetWindowLongW(hwnd, GWL_EXSTYLE) as u32;
                if (ex & WS_EX_LAYERED) != 0 {
                    SetLayeredWindowAttributes(hwnd, 0, 255, LWA_ALPHA);
                    SetWindowLongW(hwnd, GWL_EXSTYLE, (ex & !WS_EX_LAYERED) as i32);
                }
                ShowWindow(hwnd, SW_SHOWNOACTIVATE);
                SetWindowPos(
                    hwnd,
                    HWND_TOPMOST,
                    0,
                    0,
                    0,
                    0,
                    SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW,
                );
            }
        }
    }
}

unsafe extern "system" fn taskbar_guard_cb(
    _hook: HWINEVENTHOOK,
    _event: u32,
    hwnd: HWND,
    id_object: i32,
    _id_child: i32,
    _event_thread: u32,
    _event_time: u32,
) {
    if id_object != 0 || !TASKBAR_HIDDEN.load(Ordering::Relaxed) {
        return;
    }
    if is_tray_class(hwnd) {
        suppress_tray_hwnd(hwnd);
    }
}

/// 0ms event-driven WinEvent guard: intercepts any Windows attempt to show or recreate
/// Shell_TrayWnd / Shell_SecondaryTrayWnd (Win key, fullscreen exit, sleep wake, explorer restart).
fn start_taskbar_guard_hook() {
    if TASKBAR_HOOK_RUNNING.swap(true, Ordering::SeqCst) {
        return;
    }
    thread::spawn(|| unsafe {
        let flags = WINEVENT_OUTOFCONTEXT | WINEVENT_SKIPOWNPROCESS;
        let _h_create = SetWinEventHook(
            EVENT_OBJECT_CREATE,
            EVENT_OBJECT_CREATE,
            std::ptr::null_mut(),
            Some(taskbar_guard_cb),
            0,
            0,
            flags,
        );
        let _h_show = SetWinEventHook(
            EVENT_OBJECT_SHOW,
            EVENT_OBJECT_SHOW,
            std::ptr::null_mut(),
            Some(taskbar_guard_cb),
            0,
            0,
            flags,
        );
        let _h_loc = SetWinEventHook(
            EVENT_OBJECT_LOCATIONCHANGE,
            EVENT_OBJECT_LOCATIONCHANGE,
            std::ptr::null_mut(),
            Some(taskbar_guard_cb),
            0,
            0,
            flags,
        );
        let _h_fg = SetWinEventHook(
            EVENT_SYSTEM_FOREGROUND,
            EVENT_SYSTEM_FOREGROUND,
            std::ptr::null_mut(),
            Some(taskbar_guard_cb),
            0,
            0,
            flags,
        );
        let mut msg: MSG = std::mem::zeroed();
        while GetMessageW(&mut msg, std::ptr::null_mut(), 0, 0) > 0 {
            TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
    });
}

pub fn hide_native_taskbar() {
    TASKBAR_HIDDEN.store(true, Ordering::SeqCst);
    start_taskbar_guard_hook();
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
        let want_h = (rect.bottom - rect.top).max(1);
        data.uEdge = edge;
        data.rc = rect;
        SHAppBarMessage(ABM_QUERYPOS, &mut data);
        data.uEdge = edge;
        data.rc.left = rect.left;
        data.rc.right = rect.right;
        if edge == ABE_TOP {
            data.rc.bottom = data.rc.top + want_h;
        } else if edge == ABE_BOTTOM {
            data.rc.top = data.rc.bottom - want_h;
        }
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
    // Also reserve top work-area on every secondary monitor so maximized windows never hide behind their Top Bar
    if let Ok(guard) = EXTRA_TOPBARS.lock() {
        for sec in guard.iter() {
            if sec.target.hwnd != 0 && sec.target.height > 0 {
                let sec_rect = RECT {
                    left: sec.target.x,
                    top: sec.target.y,
                    right: sec.target.x + sec.target.width,
                    bottom: sec.target.y + sec.target.height,
                };
                register_appbar(sec.target.hwnd as HWND, ABE_TOP, sec_rect);
            }
        }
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
    if let Ok(mut guard) = EXTRA_TOPBARS.lock() {
        for sec in guard.drain(..) {
            remove_appbar(sec.target.hwnd);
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
    DOCK_SCREEN_BOTTOM.store(screen_bottom, Ordering::SeqCst);

    let initial_visible = !is_autohide_dock();
    DOCK_VISIBLE.store(initial_visible, Ordering::SeqCst);
    let _ = dock.emit("pavilion://dock-visibility", initial_visible);
    let _ = dock.set_ignore_cursor_events(true);

    thread::spawn(move || {
        let mut visible = initial_visible;
        let mut interactive = false;
        let mut leave_since: Option<Instant> = None;
        let mut edge_since: Option<Instant> = None;
        let mut top_leave_since: Option<Instant> = None;
        let mut last_cursor = (i32::MIN, i32::MIN);
        let mut cursor_idle_since = Instant::now();
        let mut primary_dock_origin: Option<(i32, i32, i32)> = DOCK_TARGET
            .lock()
            .ok()
            .and_then(|g| g.map(|t| (t.x, t.y, screen_bottom)));
        let mut active_mon_rect: Option<(i32, i32, i32, i32)> = None;

        while CLICKTHROUGH_RUNNING.load(Ordering::Relaxed) {
            let fullscreen = FULLSCREEN_ACTIVE.load(Ordering::Relaxed);
            let autohide = DOCK_AUTOHIDE.load(Ordering::Relaxed);
            let sm_open = START_MENU_OPEN.load(Ordering::Relaxed);
            if sm_open && WIN_HOOK_ENABLED.load(Ordering::Relaxed) {
                dismiss_native_start_menu();
            }
            let menu_open = DOCK_MENU_OPEN.load(Ordering::Relaxed) || sm_open;

            let mut cursor = POINT { x: 0, y: 0 };
            let ok = unsafe { GetCursorPos(&mut cursor) } != 0;
            if ok && (cursor.x != last_cursor.0 || cursor.y != last_cursor.1) {
                last_cursor = (cursor.x, cursor.y);
                cursor_idle_since = Instant::now();
            }

            if ok && !menu_open {
                let follow = DOCK_FOLLOW_CURSOR.load(Ordering::Relaxed);
                if follow {
                    let hmon = unsafe { MonitorFromPoint(cursor, MONITOR_DEFAULTTONEAREST) };
                    if !hmon.is_null() {
                        let mut info = MONITORINFO {
                            cbSize: size_of::<MONITORINFO>() as u32,
                            rcMonitor: RECT { left: 0, top: 0, right: 0, bottom: 0 },
                            rcWork: RECT { left: 0, top: 0, right: 0, bottom: 0 },
                            dwFlags: 0,
                        };
                        if unsafe { GetMonitorInfoW(hmon, &mut info) } != 0 {
                            let mr = info.rcMonitor;
                            let key = (mr.left, mr.top, mr.right, mr.bottom);
                            if active_mon_rect != Some(key) {
                                if let Some(target) = DOCK_TARGET.lock().ok().and_then(|g| *g) {
                                    if primary_dock_origin.is_none() {
                                        primary_dock_origin = Some((target.x, target.y, DOCK_SCREEN_BOTTOM.load(Ordering::Relaxed)));
                                    }
                                    let mon_w = (mr.right - mr.left).max(1);
                                    let new_x = mr.left + (mon_w - target.width) / 2;
                                    let new_y = mr.bottom - target.height;
                                    let old_pill_w = (PILL_RIGHT.load(Ordering::Relaxed) - PILL_LEFT.load(Ordering::Relaxed)).clamp(160, mon_w);
                                    let old_pill_h = (PILL_BOTTOM.load(Ordering::Relaxed) - PILL_TOP.load(Ordering::Relaxed)).clamp(48, target.height.max(64));
                                    let new_pill_l = mr.left + (mon_w - old_pill_w) / 2;
                                    place_dock(target.hwnd, new_x, new_y, target.width, target.height);
                                    PILL_LEFT.store(new_pill_l, Ordering::Relaxed);
                                    PILL_RIGHT.store(new_pill_l + old_pill_w, Ordering::Relaxed);
                                    PILL_TOP.store(mr.bottom - old_pill_h, Ordering::Relaxed);
                                    PILL_BOTTOM.store(mr.bottom, Ordering::Relaxed);
                                    DOCK_SCREEN_BOTTOM.store(mr.bottom, Ordering::Relaxed);
                                    active_mon_rect = Some(key);
                                }
                            }
                        }
                    }
                } else if active_mon_rect.is_some() {
                    if let (Some((px, py, pbottom)), Some(target)) = (
                        primary_dock_origin,
                        DOCK_TARGET.lock().ok().and_then(|g| *g),
                    ) {
                        let old_pill_w = (PILL_RIGHT.load(Ordering::Relaxed) - PILL_LEFT.load(Ordering::Relaxed)).max(160);
                        let old_pill_h = (PILL_BOTTOM.load(Ordering::Relaxed) - PILL_TOP.load(Ordering::Relaxed)).clamp(48, target.height.max(64));
                        let new_pill_l = px + (target.width - old_pill_w) / 2;
                        place_dock(target.hwnd, px, py, target.width, target.height);
                        PILL_LEFT.store(new_pill_l, Ordering::Relaxed);
                        PILL_RIGHT.store(new_pill_l + old_pill_w, Ordering::Relaxed);
                        PILL_TOP.store(pbottom - old_pill_h, Ordering::Relaxed);
                        PILL_BOTTOM.store(pbottom, Ordering::Relaxed);
                        DOCK_SCREEN_BOTTOM.store(pbottom, Ordering::Relaxed);
                    }
                    active_mon_rect = None;
                }
            }

            let left = PILL_LEFT.load(Ordering::Relaxed);
            let right = PILL_RIGHT.load(Ordering::Relaxed);
            let top = PILL_TOP.load(Ordering::Relaxed);
            let _bottom = PILL_BOTTOM.load(Ordering::Relaxed);
            let cur_bottom = DOCK_SCREEN_BOTTOM.load(Ordering::Relaxed);

            let inside_pill = ok
                && cursor.x >= left - 16
                && cursor.x < right + 16
                && cursor.y >= top - 18
                && cursor.y <= cur_bottom;
            let at_bottom_edge = ok
                && cursor.y >= cur_bottom - DOCK_TRIGGER_EDGE_PX
                && cursor.y <= cur_bottom + 2;
            let near_pill = ok
                && cursor.x >= left - 18
                && cursor.x < right + 18
                && cursor.y >= top - 16
                && cursor.y <= cur_bottom;

            if fullscreen {
                if visible {
                    visible = false;
                    leave_since = None;
                    DOCK_VISIBLE.store(false, Ordering::Relaxed);
                    let _ = dock.emit("pavilion://dock-visibility", false);
                }
            } else if !autohide || DOCK_TRIGGER_MODE.load(Ordering::Relaxed) == 2 {
                if !visible {
                    visible = true;
                    leave_since = None;
                    DOCK_VISIBLE.store(true, Ordering::Relaxed);
                    let _ = dock.emit("pavilion://dock-visibility", true);
                }
            } else if DOCK_TRIGGER_MODE.load(Ordering::Relaxed) == 1
                && !unsafe { foreground_overlaps_dock(top, cur_bottom, left - 200, right + 200) }
            {
                leave_since = None;
                if !visible {
                    visible = true;
                    DOCK_VISIBLE.store(true, Ordering::Relaxed);
                    let _ = dock.emit("pavilion://dock-visibility", true);
                }
            } else if menu_open || is_dock_peeking() {
                leave_since = None;
                if !visible {
                    visible = true;
                    DOCK_VISIBLE.store(true, Ordering::Relaxed);
                    let _ = dock.emit("pavilion://dock-visibility", true);
                }
            } else {
                if !visible {
                    if at_bottom_edge {
                        let delay_ms = DOCK_SHOW_DELAY_MS.load(Ordering::Relaxed) as u64;
                        let ready = if delay_ms == 0 {
                            true
                        } else {
                            let started = *edge_since.get_or_insert_with(Instant::now);
                            started.elapsed() >= Duration::from_millis(delay_ms)
                        };
                        if ready {
                            visible = true;
                            leave_since = None;
                            edge_since = None;
                            DOCK_VISIBLE.store(true, Ordering::Relaxed);
                            let _ = dock.emit("pavilion://dock-visibility", true);
                        }
                    } else {
                        edge_since = None;
                    }
                } else if near_pill || at_bottom_edge {
                    leave_since = None;
                } else {
                    let started = *leave_since.get_or_insert_with(Instant::now);
                    if started.elapsed() >= Duration::from_millis(DOCK_HIDE_DELAY_MS.load(Ordering::Relaxed) as u64) {
                        visible = false;
                        leave_since = None;
                        DOCK_VISIBLE.store(false, Ordering::Relaxed);
                        let _ = dock.emit("pavilion://dock-visibility", false);
                    }
                }
            }

            // Top Bar peek on top screen edge when auto-hidden over maximized tabbed apps
            if !fullscreen && TOPBAR_TABBED_HIDE.load(Ordering::Relaxed) && ok {
                let top_y = TOPBAR_TARGET
                    .lock()
                    .ok()
                    .and_then(|g| g.map(|t| t.y))
                    .unwrap_or(0);
                let top_h = TOPBAR_TARGET
                    .lock()
                    .ok()
                    .and_then(|g| g.map(|t| t.height))
                    .unwrap_or(32);
                let peeking = TOPBAR_PEEKING.load(Ordering::Relaxed);
                let expanded = TOPBAR_EXPANDED.load(Ordering::Relaxed);
                if cursor.y <= top_y + 4 {
                    top_leave_since = None;
                    if !peeking {
                        TOPBAR_PEEKING.store(true, Ordering::SeqCst);
                        sync_topbar_visibility();
                    }
                } else if peeking && !expanded {
                    if cursor.y <= top_y + top_h + 10 {
                        top_leave_since = None;
                    } else {
                        let started = *top_leave_since.get_or_insert_with(Instant::now);
                        if started.elapsed() >= Duration::from_millis(320) {
                            top_leave_since = None;
                            TOPBAR_PEEKING.store(false, Ordering::SeqCst);
                            sync_topbar_visibility();
                        }
                    }
                }
            } else {
                top_leave_since = None;
            }

            let should_interact = !fullscreen && visible && (inside_pill || menu_open);
            if should_interact != interactive {
                interactive = should_interact;
                let _ = dock.set_ignore_cursor_events(!should_interact);
            }

            let cursor_idle = cursor_idle_since.elapsed() >= Duration::from_millis(400);
            let sleep_ms = if fullscreen {
                250
            } else if cursor_idle && !inside_pill && !near_pill && !at_bottom_edge && !menu_open {
                180
            } else if !visible && !near_pill && !at_bottom_edge && !menu_open {
                90
            } else {
                16
            };
            thread::sleep(Duration::from_millis(sleep_ms));
        }
    });
}

#[inline]
/// Re-positions primary Top Bar, Dock, AppBars, and click-through pill bounds live
/// whenever screen resolution, DPI scaling, or primary monitor geometry changes.
pub fn relayout_primary_overlays(
    phys_x: i32,
    phys_y: i32,
    phys_w: i32,
    phys_h: i32,
    top_phys_h: i32,
    dock_x_phys: i32,
    dock_y_phys: i32,
    dock_phys_w: i32,
    dock_phys_h: i32,
    dock_reserved_phys: i32,
    pill_top: i32,
    pill_bottom: i32,
) {
    let top_hwnd = TOPBAR_TARGET
        .lock()
        .ok()
        .and_then(|g| g.map(|t| t.hwnd))
        .unwrap_or(0);
    let dock_hwnd = DOCK_TARGET
        .lock()
        .ok()
        .and_then(|g| g.map(|t| t.hwnd))
        .unwrap_or(0);

    if top_hwnd != 0 {
        place_topbar(top_hwnd, phys_x, phys_y, phys_w, top_phys_h);
    }
    if dock_hwnd != 0 {
        place_dock(dock_hwnd, dock_x_phys, dock_y_phys, dock_phys_w, dock_phys_h);
        PILL_TOP.store(pill_top, Ordering::Relaxed);
        PILL_BOTTOM.store(pill_bottom, Ordering::Relaxed);
        DOCK_SCREEN_BOTTOM.store(phys_y + phys_h, Ordering::Relaxed);
    }
    if TASKBAR_HIDDEN.load(Ordering::Relaxed) && top_hwnd != 0 && dock_hwnd != 0 {
        remove_appbars();
        register_appbars(top_hwnd, dock_hwnd, phys_w, phys_h, top_phys_h, dock_reserved_phys);
        hide_visible_tray_windows();
    }
}

pub fn update_dock_pill_bounds(pill_left: i32, pill_right: i32) {
    PILL_LEFT.store(pill_left, Ordering::Relaxed);
    PILL_RIGHT.store(pill_right, Ordering::Relaxed);
}

#[inline]
pub fn dock_pill_bounds() -> Option<(i32, i32)> {
    let l = PILL_LEFT.load(Ordering::Relaxed);
    let r = PILL_RIGHT.load(Ordering::Relaxed);
    if r > l {
        Some((l, r))
    } else {
        None
    }
}

pub fn shutdown() {
    CLICKTHROUGH_RUNNING.store(false, Ordering::SeqCst);
    WATCHER_RUNNING.store(false, Ordering::SeqCst);
    stop_win_key_hook();
    remove_appbars();
    restore_native_taskbar();
}

/* -------------------------------------------------------------------------- */
/* Dock & System actions                                                      */
/* -------------------------------------------------------------------------- */

pub fn open_external_url(url: &str) -> Result<(), String> {
    if !url.starts_with("https://") {
        return Err("Only https URLs are allowed".to_string());
    }
    if shell_open(url, None) {
        Ok(())
    } else {
        Err("Failed to open URL".to_string())
    }
}

struct StaComGuard(bool);
impl StaComGuard {
    fn enter() -> Self {
        Self(unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED).is_ok() })
    }
}
impl Drop for StaComGuard {
    fn drop(&mut self) {
        if self.0 {
            unsafe {
                CoUninitialize();
            }
        }
    }
}

fn shell_open(target: &str, args: Option<&str>) -> bool {
    let _com = StaComGuard::enter();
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

pub fn confirm_quit(lang: &str) -> bool {
    let msg = match lang.trim().to_ascii_lowercase().as_str() {
        "id" => "Keluar dari Pavilion Space?\nTaskbar Windows akan ditampilkan kembali.",
        "ja" => "\u{30D1}\u{30D3}\u{30EA}\u{30AA}\u{30F3} (Pavilion Space) \u{3092}\u{7D42}\u{4E86}\u{3057}\u{307E}\u{3059}\u{304B}\u{FF1F}\nWindows\u{30BF}\u{30B9}\u{30AF}\u{30D0}\u{30FC}\u{304C}\u{518D}\u{8868}\u{793A}\u{3055}\u{308C}\u{307E}\u{3059}\u{3002}",
        "ko" => "Pavilion Space\u{B97C} \u{C885}\u{B8CC}\u{D558}\u{C2DC}\u{ACA0}\u{C2B5}\u{B2C8}\u{AE4C}?\nWindows \u{C791}\u{C5C5} \u{D45C}\u{C2DC}\u{C904}\u{C774} \u{B2E4}\u{C2DC} \u{D45C}\u{C2DC}\u{B429}\u{B2C8}\u{B2E4}.",
        _ => "Quit Pavilion Space?\nThe Windows taskbar will be restored.",
    };
    let text = wide(msg);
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

/// Opens Windows 11 Notification Center via Win+N.
pub fn open_notifications() {
    unsafe {
        keybd_event(VK_LWIN as u8, 0, 0, 0);
        keybd_event(VK_N as u8, 0, 0, 0);
        keybd_event(VK_N as u8, 0, KEYEVENTF_KEYUP, 0);
        keybd_event(VK_LWIN as u8, 0, KEYEVENTF_KEYUP, 0);
    }
}

/// Opens Windows Clipboard History via Win+V.
pub fn open_clipboard_history() {
    unsafe {
        keybd_event(VK_LWIN as u8, 0, 0, 0);
        keybd_event(VK_V as u8, 0, 0, 0);
        keybd_event(VK_V as u8, 0, KEYEVENTF_KEYUP, 0);
        keybd_event(VK_LWIN as u8, 0, KEYEVENTF_KEYUP, 0);
    }
}

unsafe extern "system" fn find_top_app_window_cb(hwnd: HWND, lparam: LPARAM) -> i32 {
    if IsWindowVisible(hwnd) == 0 {
        return 1;
    }
    let mut pid: u32 = 0;
    GetWindowThreadProcessId(hwnd, &mut pid);
    if pid == 0 || pid == std::process::id() {
        return 1;
    }
    let mut rect = RECT {
        left: 0,
        top: 0,
        right: 0,
        bottom: 0,
    };
    if GetWindowRect(hwnd, &mut rect) == 0 || (rect.right - rect.left) < 120 || (rect.bottom - rect.top) < 80 {
        return 1;
    }
    let mut cls = [0u16; 64];
    let len = GetClassNameW(hwnd, cls.as_mut_ptr(), cls.len() as i32);
    if len > 0 {
        let name = String::from_utf16_lossy(&cls[..len as usize]);
        if matches!(
            name.as_str(),
            "Progman" | "WorkerW" | "Shell_TrayWnd" | "Shell_SecondaryTrayWnd"
        ) {
            return 1;
        }
    }
    let out = &mut *(lparam as *mut HWND);
    *out = hwnd;
    0
}

/// Snaps the topmost user application window to left, right, center, or maximize.
pub fn snap_active_window(mode: &str) {
    unsafe {
        let mut target: HWND = std::ptr::null_mut();
        EnumWindows(
            Some(find_top_app_window_cb),
            &mut target as *mut HWND as LPARAM,
        );
        if target.is_null() || IsWindow(target) == 0 {
            return;
        }

        if mode == "maximize" {
            ShowWindow(target, SW_MAXIMIZE);
            return;
        }

        let mut wa = RECT {
            left: 0,
            top: 0,
            right: 1920,
            bottom: 1080,
        };
        SystemParametersInfoW(SPI_GETWORKAREA, 0, &mut wa as *mut RECT as *mut _, 0);
        let w = (wa.right - wa.left).max(400);
        let h = (wa.bottom - wa.top).max(300);

        ShowWindow(target, SW_RESTORE);
        let (x, y, nw, nh) = match mode {
            "left" => (wa.left, wa.top, w / 2, h),
            "right" => (wa.left + w / 2, wa.top, w - w / 2, h),
            "center" => {
                let cw = (w as f64 * 0.74).round() as i32;
                let ch = (h as f64 * 0.80).round() as i32;
                (wa.left + (w - cw) / 2, wa.top + (h - ch) / 2, cw, ch)
            }
            _ => return,
        };

        SetWindowPos(
            target,
            std::ptr::null_mut(),
            x,
            y,
            nw,
            nh,
            SWP_NOZORDER | SWP_NOACTIVATE,
        );
    }
}

#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SpotlightApp {
    pub name: String,
    pub path: String,
    pub category: String,
}

static SPOTLIGHT_INDEX: OnceLock<Vec<SpotlightApp>> = OnceLock::new();

fn collect_shortcuts(dir: &std::path::Path, out: &mut Vec<SpotlightApp>, seen: &mut std::collections::HashSet<String>, depth: u8) {
    if depth > 3 {
        return;
    }
    let Ok(entries) = std::fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() {
            collect_shortcuts(&path, out, seen, depth + 1);
        } else if path
            .extension()
            .and_then(|e| e.to_str())
            .map(|e| e.eq_ignore_ascii_case("lnk"))
            .unwrap_or(false)
        {
            let Some(stem) = path.file_stem().and_then(|s| s.to_str()) else {
                continue;
            };
            let lower = stem.to_ascii_lowercase();
            if lower.contains("uninstall") || lower.contains("readme") || lower.contains("help") {
                continue;
            }
            if seen.insert(lower) {
                out.push(SpotlightApp {
                    name: stem.to_string(),
                    path: path.to_string_lossy().to_string(),
                    category: "App".to_string(),
                });
            }
        }
    }
}


#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StartMenuRecentItem {
    pub name: String,
    pub path: String,
    pub kind: String,
    pub modified_secs: u64,
}

#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StartMenuProfile {
    pub username: String,
    pub recent: Vec<StartMenuRecentItem>,
}

fn ensure_spotlight_index() -> &'static Vec<SpotlightApp> {
    SPOTLIGHT_INDEX.get_or_init(|| {
        let mut apps = Vec::new();
        let mut seen = std::collections::HashSet::new();
        if let Ok(pd) = std::env::var("ProgramData") {
            let p = std::path::Path::new(&pd).join("Microsoft\\Windows\\Start Menu\\Programs");
            collect_shortcuts(&p, &mut apps, &mut seen, 0);
        }
        if let Ok(ad) = std::env::var("APPDATA") {
            let p = std::path::Path::new(&ad).join("Microsoft\\Windows\\Start Menu\\Programs");
            collect_shortcuts(&p, &mut apps, &mut seen, 0);
        }
        apps.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
        apps
    })
}

pub fn get_all_start_menu_apps() -> Vec<SpotlightApp> {
    ensure_spotlight_index().clone()
}

pub fn get_start_menu_profile() -> StartMenuProfile {
    let username = std::env::var("USERNAME")
        .ok()
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| "User".to_string());

    let mut recent: Vec<StartMenuRecentItem> = Vec::new();
    let mut seen = std::collections::HashSet::new();

    if let Ok(ad) = std::env::var("APPDATA") {
        let recent_dir = std::path::Path::new(&ad).join("Microsoft\\Windows\\Recent");
        if let Ok(entries) = std::fs::read_dir(recent_dir) {
            for entry in entries.flatten() {
                let path = entry.path();
                if path.is_dir() {
                    continue;
                }
                let is_lnk = path
                    .extension()
                    .and_then(|e| e.to_str())
                    .map(|e| e.eq_ignore_ascii_case("lnk"))
                    .unwrap_or(false);
                if !is_lnk {
                    continue;
                }
                let Some(stem) = path.file_stem().and_then(|s| s.to_str()) else {
                    continue;
                };
                let trimmed = stem.trim();
                if trimmed.is_empty() || trimmed.starts_with("http") {
                    continue;
                }
                let lower = trimmed.to_ascii_lowercase();
                if !seen.insert(lower.clone()) {
                    continue;
                }
                let modified_secs = entry
                    .metadata()
                    .ok()
                    .and_then(|m| m.modified().ok())
                    .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                    .map(|d| d.as_secs())
                    .unwrap_or(0);
                let kind = if lower.ends_with(".png")
                    || lower.ends_with(".jpg")
                    || lower.ends_with(".jpeg")
                    || lower.ends_with(".webp")
                    || lower.ends_with(".gif")
                    || lower.ends_with(".mp4")
                {
                    "media".to_string()
                } else {
                    "doc".to_string()
                };
                recent.push(StartMenuRecentItem {
                    name: trimmed.to_string(),
                    path: path.to_string_lossy().to_string(),
                    kind,
                    modified_secs,
                });
            }
        }
    }

    recent.sort_by(|a, b| b.modified_secs.cmp(&a.modified_secs));
    recent.truncate(24);

    StartMenuProfile { username, recent }
}

pub fn open_user_folder(kind: &str) -> Result<(), String> {
    let profile = std::env::var("USERPROFILE").unwrap_or_else(|_| ".".to_string());
    let base = std::path::Path::new(&profile);
    let target = match kind {
        "documents" => base.join("Documents"),
        "pictures" => base.join("Pictures"),
        "downloads" => base.join("Downloads"),
        _ => base.to_path_buf(),
    };
    let s = target.to_string_lossy().to_string();
    if shell_open("explorer.exe", Some(&s)) {
        Ok(())
    } else {
        Err("Failed to open folder".to_string())
    }
}

pub fn power_action(action: &str) -> Result<(), String> {
    let ok = match action {
        "lock" => shell_open("rundll32.exe", Some("user32.dll,LockWorkStation")),
        "sleep" => shell_open("rundll32.exe", Some("powrprof.dll,SetSuspendState 0,1,0")),
        "restart" => Command::new("shutdown")
            .args(["/r", "/t", "0"])
            .creation_flags(CREATE_NO_WINDOW)
            .spawn()
            .is_ok(),
        "shutdown" => Command::new("shutdown")
            .args(["/s", "/t", "0"])
            .creation_flags(CREATE_NO_WINDOW)
            .spawn()
            .is_ok(),
        _ => false,
    };
    if ok {
        Ok(())
    } else {
        Err(format!("Unsupported or failed power action: {action}"))
    }
}

pub fn search_spotlight_apps(query: &str) -> Vec<SpotlightApp> {
    let index = SPOTLIGHT_INDEX.get_or_init(|| {
        let mut apps = Vec::new();
        let mut seen = std::collections::HashSet::new();
        if let Ok(pd) = std::env::var("ProgramData") {
            let p = std::path::Path::new(&pd).join("Microsoft\\Windows\\Start Menu\\Programs");
            collect_shortcuts(&p, &mut apps, &mut seen, 0);
        }
        if let Ok(ad) = std::env::var("APPDATA") {
            let p = std::path::Path::new(&ad).join("Microsoft\\Windows\\Start Menu\\Programs");
            collect_shortcuts(&p, &mut apps, &mut seen, 0);
        }
        apps.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
        apps
    });

    let q = query.trim().to_ascii_lowercase();
    if q.is_empty() {
        return index.iter().take(8).cloned().collect();
    }

    let mut starts = Vec::new();
    let mut contains = Vec::new();
    for app in index {
        let lower = app.name.to_ascii_lowercase();
        if lower.starts_with(&q) {
            starts.push(app.clone());
        } else if lower.contains(&q) {
            contains.push(app.clone());
        }
    }
    starts.extend(contains);
    starts.truncate(8);
    starts
}

pub fn launch_file_path(path: &str) {
    let trimmed = path.trim();
    if trimmed.is_empty() {
        return;
    }
    unsafe {
        let verb = wide("open");
        let file = wide(trimmed);
        ShellExecuteW(
            std::ptr::null_mut(),
            verb.as_ptr(),
            file.as_ptr(),
            std::ptr::null(),
            std::ptr::null(),
            SW_SHOWNORMAL,
        );
    }
}
/* -------------------------------------------------------------------------- */
/* Low-level Windows Key hook -> Pavilion Start Menu (solo tap only)          */
/* -------------------------------------------------------------------------- */

static WIN_HOOK_ENABLED: AtomicBool = AtomicBool::new(true);
static WIN_HOOK_THREAD_ID: AtomicU32 = AtomicU32::new(0);
static WIN_DOWN: AtomicBool = AtomicBool::new(false);
static WIN_PENDING_DOWN: AtomicBool = AtomicBool::new(false);
static WIN_COMBO: AtomicBool = AtomicBool::new(false);
static WIN_DOWN_VK: AtomicU32 = AtomicU32::new(0);
static WIN_DOWN_EXT: AtomicBool = AtomicBool::new(false);
static WIN_HOOK_APP: OnceLock<tauri::AppHandle> = OnceLock::new();
static WIN_HOOK_STARTED: AtomicBool = AtomicBool::new(false);
static WIN_LOG_TX: OnceLock<std::sync::mpsc::SyncSender<String>> = OnceLock::new();

fn log_winkey(msg: String) {
    let tx = WIN_LOG_TX.get_or_init(|| {
        let (tx, rx) = std::sync::mpsc::sync_channel::<String>(128);
        thread::Builder::new()
            .name("pavilion-winkey-log".into())
            .spawn(move || {
                use std::io::Write;
                let path = std::env::temp_dir().join("pavilion-winkey.log");
                while let Ok(line) = rx.recv() {
                    if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(&path) {
                        let _ = writeln!(f, "{line}");
                    }
                }
            })
            .ok();
        tx
    });
    let _ = tx.try_send(msg);
}

/// Immediately hides Windows 11's native StartMenuExperienceHost overlay if it popped up
/// despite the low-level Win-key hook (e.g. Windows 11 24H2/25H2 or third-party hook chains).
pub fn dismiss_native_start_menu() -> bool {
    const WM_CANCELMODE_MSG: u32 = 0x001F;
    unsafe extern "system" fn enum_cb(hwnd: HWND, lparam: LPARAM) -> i32 {
        if IsWindowVisible(hwnd) == 0 || is_window_cloaked(hwnd) {
            return 1;
        }
        let mut cls = [0u16; 64];
        let clen = GetClassNameW(hwnd, cls.as_mut_ptr(), cls.len() as i32);
        if clen <= 0 {
            return 1;
        }
        let cls_name = String::from_utf16_lossy(&cls[..clen as usize]);
        if cls_name != "Windows.UI.Core.CoreWindow"
            && cls_name != "ApplicationFrameWindow"
            && cls_name != "XamlExplorerHostIslandWindow"
        {
            return 1;
        }
        if let Some(exe) = crate::taskbar::exe_path_for_hwnd(hwnd as isize) {
            if exe.to_ascii_lowercase().ends_with("\\startmenuexperiencehost.exe") {
                PostMessageW(hwnd, WM_CANCELMODE_MSG, 0, 0);
                ShowWindowAsync(hwnd, SW_HIDE);
                let found = &mut *(lparam as *mut bool);
                *found = true;
            }
        }
        1
    }
    let mut dismissed = false;
    unsafe {
        EnumWindows(Some(enum_cb), (&mut dismissed as *mut bool) as LPARAM);
    }
    if dismissed {
        log_winkey("dismiss_native_start_menu=HIDDEN".to_string());
    }
    dismissed
}

pub fn set_win_key_hook_enabled(enabled: bool) {
    WIN_HOOK_ENABLED.store(enabled, Ordering::Relaxed);
    if !enabled {
        WIN_DOWN.store(false, Ordering::Relaxed);
        WIN_PENDING_DOWN.store(false, Ordering::Relaxed);
        WIN_COMBO.store(false, Ordering::Relaxed);
    }
}

pub fn stop_win_key_hook() {
    let tid = WIN_HOOK_THREAD_ID.swap(0, Ordering::SeqCst);
    if tid != 0 {
        unsafe {
            PostThreadMessageW(tid, WM_QUIT, 0, 0);
        }
    }
}

unsafe extern "system" fn win_key_hook_proc(
    n_code: i32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    if n_code >= 0 && lparam != 0 {
        let kb = &*(lparam as *const KBDLLHOOKSTRUCT);
        // Ignore injected events (including our own 0xCF + VK_LWIN mask batch and Win+D/N/V shortcuts)
        if (kb.flags & LLKHF_INJECTED) == 0 {
            let vk = kb.vkCode as u16;
            let msg = wparam as u32;
            let is_win = vk == VK_LWIN || vk == VK_RWIN;
            let is_down = msg == WM_KEYDOWN || msg == WM_SYSKEYDOWN;
            let is_up = msg == WM_KEYUP || msg == WM_SYSKEYUP;
            let ext_flag = if (kb.flags & 1) != 0 { KEYEVENTF_EXTENDEDKEY } else { 0 };

            let en = WIN_HOOK_ENABLED.load(Ordering::Relaxed);
            let fs = FULLSCREEN_ACTIVE.load(Ordering::Relaxed);
            let sm = START_MENU_OPEN.load(Ordering::Relaxed);
            let bypass = !en || (fs && !sm);

            if is_win {
                log_winkey(format!(
                    "pt_evt msg=0x{:X} vk=0x{:X} flags=0x{:X} en={} fs={} sm={} bypass={} wd={} wc={}",
                    msg,
                    vk,
                    kb.flags,
                    en,
                    fs,
                    sm,
                    bypass,
                    WIN_DOWN.load(Ordering::Relaxed),
                    WIN_COMBO.load(Ordering::Relaxed),
                ));
            }

            if bypass {
                WIN_DOWN.store(false, Ordering::SeqCst);
                WIN_COMBO.store(false, Ordering::SeqCst);
            } else if is_win && is_down {
                // Microsoft PowerToys pattern: let VK_LWIN/VK_RWIN key-down pass through natively
                // so all Win+* combos (Win+Shift+S, Win+D, Win+Tab, Win+L, Win+Arrows) work untouched.
                if !WIN_DOWN.swap(true, Ordering::SeqCst) {
                    WIN_COMBO.store(false, Ordering::SeqCst);
                    WIN_DOWN_VK.store(vk as u32, Ordering::SeqCst);
                    WIN_DOWN_EXT.store(ext_flag != 0, Ordering::SeqCst);
                }
            } else if !is_win && is_down && WIN_DOWN.load(Ordering::SeqCst) {
                // Any other key pressed while Win is held marks this as a native Windows combo.
                WIN_COMBO.store(true, Ordering::SeqCst);
            } else if is_win && is_up {
                let was_down = WIN_DOWN.swap(false, Ordering::SeqCst);
                let was_combo = WIN_COMBO.swap(false, Ordering::SeqCst);
                if was_down && !was_combo {
                    // Microsoft PowerToys target_state.cpp pattern:
                    // Atomically inject reserved VK 0xCF down+up followed by Win key-up, then swallow
                    // the original hardware Win key-up (return 1). Because win32k sees 0xCF before
                    // Win key-up in one atomic batch, it never fires SC_TASKLIST / Windows Start Menu.
                    const VK_MASK_POWERTOYS: u16 = 0xCF;
                    let make_input = |code: u16, flags: u32| INPUT {
                        r#type: INPUT_KEYBOARD,
                        Anonymous: INPUT_0 {
                            ki: KEYBDINPUT {
                                wVk: code,
                                wScan: 0,
                                dwFlags: flags,
                                time: 0,
                                dwExtraInfo: 0,
                            },
                        },
                    };
                    let seq = [
                        make_input(VK_MASK_POWERTOYS, 0),
                        make_input(VK_MASK_POWERTOYS, KEYEVENTF_KEYUP),
                        make_input(vk, ext_flag | KEYEVENTF_KEYUP),
                    ];
                    SendInput(seq.len() as u32, seq.as_ptr(), std::mem::size_of::<INPUT>() as i32);

                    if let Some(app) = WIN_HOOK_APP.get().cloned() {
                        thread::spawn(move || {
                            crate::toggle_start_menu_from_hook(app);
                        });
                    }
                    return 1;
                }
            }
        }
    }
    CallNextHookEx(std::ptr::null_mut(), n_code, wparam, lparam)
}

pub fn start_win_key_hook(app: tauri::AppHandle) {
    let _ = WIN_HOOK_APP.set(app);
    if WIN_HOOK_STARTED.swap(true, Ordering::SeqCst) {
        return;
    }
    thread::Builder::new()
        .name("pavilion-winkey-hook".into())
        .spawn(|| unsafe {
            let tid = GetCurrentThreadId();
            WIN_HOOK_THREAD_ID.store(tid, Ordering::SeqCst);
            let hmod = windows_sys::Win32::System::LibraryLoader::GetModuleHandleW(std::ptr::null());
            let hook: HHOOK = SetWindowsHookExW(WH_KEYBOARD_LL, Some(win_key_hook_proc), hmod, 0);
            if hook.is_null() {
                log_winkey("SetWindowsHookExW FAILED (null)".to_string());
                WIN_HOOK_THREAD_ID.store(0, Ordering::SeqCst);
                WIN_HOOK_STARTED.store(false, Ordering::SeqCst);
                return;
            }
            log_winkey("SetWindowsHookExW OK".to_string());
            let mut msg: MSG = std::mem::zeroed();
            while GetMessageW(&mut msg, std::ptr::null_mut(), 0, 0) > 0 {
                TranslateMessage(&msg);
                DispatchMessageW(&msg);
            }
            UnhookWindowsHookEx(hook);
            WIN_HOOK_THREAD_ID.store(0, Ordering::SeqCst);
            WIN_HOOK_STARTED.store(false, Ordering::SeqCst);
        })
        .ok();
}
