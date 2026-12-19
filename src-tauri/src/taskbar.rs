use std::collections::hash_map::DefaultHasher;
use std::collections::{HashMap, HashSet};
use std::ffi::OsStr;
use std::hash::{Hash, Hasher};
use std::mem::{size_of, zeroed};
use std::os::windows::ffi::OsStrExt;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicI32, Ordering};
use std::sync::{Mutex, OnceLock};
use std::thread;
use std::time::Duration;

use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use image::codecs::png::PngEncoder;
use image::{ExtendedColorType, ImageEncoder};
use serde::Serialize;
use windows::core::PCWSTR;
use windows::Win32::Foundation::SIZE;
use windows::Win32::System::Com::{
    CoInitializeEx, CoUninitialize, COINIT_APARTMENTTHREADED, COINIT_MULTITHREADED,
};

struct ComGuard(bool);
impl ComGuard {
    fn enter() -> Self {
        Self(unsafe { CoInitializeEx(None, COINIT_MULTITHREADED).is_ok() })
    }
}
impl Drop for ComGuard {
    fn drop(&mut self) {
        if self.0 {
            unsafe {
                CoUninitialize();
            }
        }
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

#[link(name = "advapi32")]
extern "system" {
    fn OpenProcessToken(
        process_handle: *mut std::ffi::c_void,
        desired_access: u32,
        token_handle: *mut *mut std::ffi::c_void,
    ) -> i32;
    fn GetTokenInformation(
        token_handle: *mut std::ffi::c_void,
        token_information_class: u32,
        token_information: *mut std::ffi::c_void,
        token_information_length: u32,
        return_length: *mut u32,
    ) -> i32;
}

#[link(name = "kernel32")]
extern "system" {
    fn GetCurrentProcess() -> *mut std::ffi::c_void;
}

fn is_process_handle_elevated(proc_handle: *mut std::ffi::c_void) -> Option<bool> {
    const TOKEN_QUERY: u32 = 0x0008;
    const TOKEN_ELEVATION_CLASS: u32 = 20;
    unsafe {
        let mut token: *mut std::ffi::c_void = std::ptr::null_mut();
        if OpenProcessToken(proc_handle, TOKEN_QUERY, &mut token) == 0 || token.is_null() {
            return None;
        }
        let mut elevated: u32 = 0;
        let mut ret_len: u32 = 0;
        let ok = GetTokenInformation(
            token,
            TOKEN_ELEVATION_CLASS,
            (&mut elevated as *mut u32).cast(),
            size_of::<u32>() as u32,
            &mut ret_len,
        );
        CloseHandle(token);
        if ok != 0 {
            Some(elevated != 0)
        } else {
            None
        }
    }
}

fn is_current_process_elevated() -> bool {
    static SELF_ELEVATED: OnceLock<bool> = OnceLock::new();
    *SELF_ELEVATED.get_or_init(|| {
        is_process_handle_elevated(unsafe { GetCurrentProcess() }).unwrap_or(false)
    })
}

/// Returns true when the target window belongs to an elevated (Administrator) process
/// while Pavilion itself is running as a standard user (so Windows UIPI blocks window messages).
fn is_hwnd_blocked_by_uipi(handle: HWND) -> bool {
    if is_current_process_elevated() || handle.is_null() {
        return false;
    }
    unsafe {
        let mut pid: u32 = 0;
        GetWindowThreadProcessId(handle, &mut pid);
        if pid == 0 || pid == std::process::id() {
            return false;
        }
        let proc_handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
        if proc_handle.is_null() {
            // Access denied on OpenProcess for a live PID strongly indicates elevated/protected process
            return true;
        }
        let elev = is_process_handle_elevated(proc_handle);
        CloseHandle(proc_handle);
        // None (ERROR_ACCESS_DENIED on OpenProcessToken) also means target is higher-integrity
        elev.unwrap_or(true)
    }
}

use windows::Win32::UI::Shell::{
    IShellItemImageFactory, SHCreateItemFromParsingName, SIIGBF_BIGGERSIZEOK, SIIGBF_ICONONLY,
};
use windows_sys::Win32::Foundation::{CloseHandle, ERROR_SUCCESS, HWND, LPARAM, POINT, RECT};
use windows_sys::Win32::Graphics::Gdi::{
    CreateCompatibleDC, CreateRectRgn, DeleteDC, DeleteObject, GetDIBits, GetMonitorInfoW,
    GetObjectW, MonitorFromPoint, MonitorFromWindow, SetWindowRgn, BITMAP, BITMAPINFO, BITMAPINFOHEADER, BI_RGB,
    DIB_RGB_COLORS, HMONITOR, MONITORINFO, MONITOR_DEFAULTTONEAREST, RGBQUAD,
};
use windows_sys::Win32::Storage::Packaging::Appx::GetApplicationUserModelId;
use windows_sys::Win32::System::Threading::{
    AttachThreadInput, GetCurrentThreadId, OpenProcess, QueryFullProcessImageNameW,
    PROCESS_QUERY_LIMITED_INFORMATION,
};
use windows_sys::Win32::UI::Input::KeyboardAndMouse::{
    keybd_event, KEYEVENTF_EXTENDEDKEY, KEYEVENTF_KEYUP, VK_MENU,
};
use windows_sys::Win32::UI::Shell::{
    SHGetFileInfoW, ShellExecuteW, SHFILEINFOW, SHGFI_ICON, SHGFI_LARGEICON,
};
use windows_sys::Win32::UI::WindowsAndMessaging::{
    DestroyIcon, EnumChildWindows, EnumWindows, GetCursorPos, GetForegroundWindow, GetIconInfo, GetWindow,
    GetWindowLongW, GetWindowPlacement, GetWindowRect, GetWindowTextLengthW, GetWindowTextW,
    AllowSetForegroundWindow, BringWindowToTop, GetWindowThreadProcessId,
    IsIconic, IsWindow, IsWindowVisible, IsZoomed, SetForegroundWindow, ASFW_ANY,
    SetLayeredWindowAttributes, SetWindowLongW, SetWindowPlacement, SetWindowPos,
    ShowWindowAsync, PostMessageW, GWL_EXSTYLE, GWL_STYLE, GW_OWNER, ICONINFO, LWA_ALPHA,
    SWP_FRAMECHANGED, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SWP_NOZORDER, SW_HIDE, SW_MAXIMIZE,
    WM_CLOSE, WS_CAPTION, WS_MAXIMIZE, WS_THICKFRAME, SW_MINIMIZE, SW_RESTORE, SW_SHOW,
    SW_SHOWNOACTIVATE, SW_SHOWNORMAL,
    WINDOWPLACEMENT, WS_EX_APPWINDOW, WS_EX_LAYERED, WS_EX_TOOLWINDOW,
};

#[link(name = "user32")]
extern "system" {
    fn GetDpiForWindow(hwnd: HWND) -> u32;
}

const APPS_FOLDER_PREFIX: &str = "shell:AppsFolder\\";
const ANIM_FRAMES: u32 = 18;
const ANIM_FRAME_SLEEP: Duration = Duration::from_millis(10);

#[derive(Serialize, Clone)]
pub struct WindowEntry {
    pub hwnd: isize,
    pub title: String,
    pub minimized: bool,
}

#[derive(Serialize, Clone)]
pub struct TaskbarItem {
    pub id: String,
    pub label: String,
    pub target: String,
    pub icon_data_url: Option<String>,
    pub running: bool,
    pub minimized: bool,
    pub pinned: bool,
    pub hwnd: Option<isize>,
    pub windows: Vec<WindowEntry>,
}

struct RunningWindow {
    hwnd: isize,
    title: String,
    exe_path: String,
    norm_exe: String,
    norm_title: String,
    minimized: bool,
}

#[derive(Clone, Copy)]
struct SavedWindowState {
    rect: RECT,
    was_maximized: bool,
    hmon: isize,
}

const MAX_ICON_CACHE: usize = 320;
static ICON_CACHE: OnceLock<Mutex<HashMap<String, Option<String>>>> = OnceLock::new();
static RUNNING_ORDER: OnceLock<Mutex<Vec<String>>> = OnceLock::new();
static SAVED_WINDOWS: OnceLock<Mutex<HashMap<isize, SavedWindowState>>> = OnceLock::new();
static ANIMATING_HWNDS: OnceLock<Mutex<HashSet<isize>>> = OnceLock::new();

struct AnimatingGuard(isize);

impl AnimatingGuard {
    fn try_acquire(hwnd: isize) -> Option<Self> {
        let set = ANIMATING_HWNDS.get_or_init(|| Mutex::new(HashSet::new()));
        let mut guard = match set.lock() {
            Ok(g) => g,
            Err(poisoned) => poisoned.into_inner(),
        };
        if guard.insert(hwnd) {
            Some(Self(hwnd))
        } else {
            None
        }
    }
}

impl Drop for AnimatingGuard {
    fn drop(&mut self) {
        if let Some(set) = ANIMATING_HWNDS.get() {
            if let Ok(mut guard) = set.lock() {
                guard.remove(&self.0);
            }
        }
    }
}

static LAST_DOCK_HWNDS: OnceLock<Mutex<Vec<Option<isize>>>> = OnceLock::new();

/// Computes the exact physical screen (x, y) of a window's icon slot in the Dock
/// using the cached Dock order + pill bounds (zero Win32 syscalls, <1us latency).
pub fn dock_icon_point_for_hwnd(raw_hwnd: isize) -> (i32, i32) {
    let (default_x, default_y) = crate::shell::dock_center_point();
    let Some((pill_l, pill_r)) = crate::shell::dock_pill_bounds() else {
        return (default_x, default_y);
    };
    let cache = LAST_DOCK_HWNDS.get_or_init(|| Mutex::new(Vec::new()));
    if let Ok(hwnds) = cache.lock() {
        if let Some(idx) = hwnds.iter().position(|h| *h == Some(raw_hwnd)) {
            // +1 slot for the Trash icon at the right edge of the Dock pill
            let total_slots = (hwnds.len() + 1).max(1) as f64;
            let pill_w = (pill_r - pill_l).max(1) as f64;
            let slot_w = pill_w / total_slots;
            let x = pill_l + ((idx as f64 + 0.5) * slot_w).round() as i32;
            return (x.clamp(pill_l + 20, pill_r - 20), default_y);
        }
    }
    (default_x, default_y)
}

pub fn is_animating_hwnd(hwnd: isize) -> bool {
    ANIMATING_HWNDS
        .get()
        .and_then(|set| set.lock().ok())
        .map(|guard| guard.contains(&hwnd))
        .unwrap_or(false)
}

#[inline]
fn wide(text: &str) -> Vec<u16> {
    OsStr::new(text).encode_wide().chain(std::iter::once(0)).collect()
}

#[inline]
fn normalize_key(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    for c in text.chars() {
        if c.is_alphanumeric() {
            for lower in c.to_lowercase() {
                out.push(lower);
            }
        }
    }
    out
}

#[inline]
fn lerp(a: f64, b: f64, t: f64) -> i32 {
    (a + (b - a) * t).round() as i32
}

/// Lightweight fingerprint to skip redundant IPC serialization when nothing changed.
pub fn compute_fingerprint(items: &[TaskbarItem]) -> u64 {
    let mut hasher = DefaultHasher::new();
    items.len().hash(&mut hasher);
    for item in items {
        item.id.hash(&mut hasher);
        item.label.hash(&mut hasher);
        item.running.hash(&mut hasher);
        item.minimized.hash(&mut hasher);
        item.pinned.hash(&mut hasher);
        item.hwnd.hash(&mut hasher);
    }
    hasher.finish()
}

fn hbitmap_to_png_data_url(hbm: *mut core::ffi::c_void) -> Option<String> {
    if hbm.is_null() {
        return None;
    }
    unsafe {
        let mut bm: BITMAP = zeroed();
        let got = GetObjectW(
            hbm,
            size_of::<BITMAP>() as i32,
            &mut bm as *mut BITMAP as *mut core::ffi::c_void,
        );
        if got <= 0 || bm.bmWidth <= 0 || bm.bmHeight <= 0 {
            return None;
        }

        let w = bm.bmWidth as u32;
        let h = bm.bmHeight as u32;
        let mut bi = BITMAPINFO {
            bmiHeader: BITMAPINFOHEADER {
                biSize: size_of::<BITMAPINFOHEADER>() as u32,
                biWidth: bm.bmWidth,
                biHeight: -bm.bmHeight,
                biPlanes: 1,
                biBitCount: 32,
                biCompression: BI_RGB,
                biSizeImage: 0,
                biXPelsPerMeter: 0,
                biYPelsPerMeter: 0,
                biClrUsed: 0,
                biClrImportant: 0,
            },
            bmiColors: [RGBQUAD {
                rgbBlue: 0,
                rgbGreen: 0,
                rgbRed: 0,
                rgbReserved: 0,
            }],
        };

        let mut pixels = vec![0u8; (w * h * 4) as usize];
        let hdc = CreateCompatibleDC(std::ptr::null_mut());
        if hdc.is_null() {
            return None;
        }
        let lines = GetDIBits(
            hdc,
            hbm,
            0,
            h,
            pixels.as_mut_ptr() as *mut core::ffi::c_void,
            &mut bi,
            DIB_RGB_COLORS,
        );
        DeleteDC(hdc);
        if lines <= 0 {
            return None;
        }

        let mut any_alpha = false;
        for px in pixels.chunks_exact_mut(4) {
            px.swap(0, 2);
            if px[3] != 0 {
                any_alpha = true;
            }
        }
        if !any_alpha {
            for px in pixels.chunks_exact_mut(4) {
                px[3] = 255;
            }
        }

        let mut png_bytes = Vec::with_capacity(2048);
        if PngEncoder::new(&mut png_bytes)
            .write_image(&pixels, w, h, ExtendedColorType::Rgba8)
            .is_ok()
        {
            Some(format!("data:image/png;base64,{}", BASE64.encode(&png_bytes)))
        } else {
            None
        }
    }
}

/// High-resolution icon extraction supporting both UWP (`shell:AppsFolder\...`) and Win32 files.
fn extract_icon_via_shell_factory(path: &str) -> Option<String> {
    let wide_path = wide(path);
    let _com = ComGuard::enter();
    unsafe {
        let factory: IShellItemImageFactory =
            SHCreateItemFromParsingName(PCWSTR(wide_path.as_ptr()), None).ok()?;
        let hbm = factory
            .GetImage(SIZE { cx: 64, cy: 64 }, SIIGBF_ICONONLY | SIIGBF_BIGGERSIZEOK)
            .ok()?;
        let data_url = hbitmap_to_png_data_url(hbm.0);
        DeleteObject(hbm.0);
        data_url
    }
}

fn extract_icon_via_shgetfileinfo(path: &str) -> Option<String> {
    let wide_path = wide(path);
    unsafe {
        let mut shfi: SHFILEINFOW = zeroed();
        let res = SHGetFileInfoW(
            wide_path.as_ptr(),
            0,
            &mut shfi,
            size_of::<SHFILEINFOW>() as u32,
            SHGFI_ICON | SHGFI_LARGEICON,
        );
        if res == 0 || shfi.hIcon.is_null() {
            return None;
        }

        let mut icon_info: ICONINFO = zeroed();
        if GetIconInfo(shfi.hIcon, &mut icon_info) == 0 {
            DestroyIcon(shfi.hIcon);
            return None;
        }

        let data_url = hbitmap_to_png_data_url(icon_info.hbmColor as _);

        if !icon_info.hbmColor.is_null() {
            DeleteObject(icon_info.hbmColor as _);
        }
        if !icon_info.hbmMask.is_null() {
            DeleteObject(icon_info.hbmMask as _);
        }
        DestroyIcon(shfi.hIcon);

        data_url
    }
}

pub(crate) fn extract_icon_for_path(path: &str) -> Option<String> {
    extract_icon_data_url(path)
}

fn extract_icon_data_url(path: &str) -> Option<String> {
    let cache = ICON_CACHE.get_or_init(|| Mutex::new(HashMap::with_capacity(32)));
    if let Ok(guard) = cache.lock() {
        if let Some(cached) = guard.get(path) {
            return cached.clone();
        }
    }

    let extracted = extract_icon_via_shell_factory(path).or_else(|| {
        if path.starts_with(APPS_FOLDER_PREFIX) {
            None
        } else {
            extract_icon_via_shgetfileinfo(path)
        }
    });

    if let Ok(mut guard) = cache.lock() {
        if guard.len() >= MAX_ICON_CACHE {
            let drop_n = (MAX_ICON_CACHE / 2).max(1);
            let keys: Vec<String> = guard.keys().take(drop_n).cloned().collect();
            for k in keys {
                guard.remove(&k);
            }
        }
        guard.insert(path.to_string(), extracted.clone());
    }
    extracted
}

fn pinned_shortcuts() -> Vec<PathBuf> {
    let Ok(appdata) = std::env::var("APPDATA") else {
        return Vec::new();
    };
    let dir = Path::new(&appdata)
        .join("Microsoft")
        .join("Internet Explorer")
        .join("Quick Launch")
        .join("User Pinned")
        .join("TaskBar");

    let Ok(entries) = std::fs::read_dir(dir) else {
        return Vec::new();
    };

    let mut links: Vec<PathBuf> = entries
        .flatten()
        .map(|e| e.path())
        .filter(|p| {
            p.extension()
                .and_then(|ext| ext.to_str())
                .is_some_and(|ext| ext.eq_ignore_ascii_case("lnk"))
        })
        .collect();

    links.sort();
    links
}

fn process_exe_path(pid: u32) -> Option<String> {
    unsafe {
        let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
        if handle.is_null() {
            return None;
        }
        let mut buf = [0u16; 512];
        let mut len = buf.len() as u32;
        let ok = QueryFullProcessImageNameW(handle, 0, buf.as_mut_ptr(), &mut len);
        CloseHandle(handle);
        if ok == 0 || len == 0 {
            return None;
        }
        Some(String::from_utf16_lossy(&buf[..len as usize]))
    }
}

fn process_aumid(pid: u32) -> Option<String> {
    unsafe {
        let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
        if handle.is_null() {
            return None;
        }
        let mut buf = [0u16; 256];
        let mut len = buf.len() as u32;
        let status = GetApplicationUserModelId(handle, &mut len, buf.as_mut_ptr());
        CloseHandle(handle);
        if status != ERROR_SUCCESS || len <= 1 {
            return None;
        }
        Some(String::from_utf16_lossy(&buf[..(len as usize - 1)]))
    }
}

/// Resolves the real UWP/Store app AUMID hosted inside an `ApplicationFrameHost.exe` window.
fn resolve_uwp_aumid(frame_hwnd: HWND, host_pid: u32) -> Option<String> {
    struct Probe {
        host_pid: u32,
        child_pid: Option<u32>,
    }

    unsafe extern "system" fn find_child(hwnd: HWND, lparam: LPARAM) -> i32 {
        let probe = &mut *(lparam as *mut Probe);
        let mut pid: u32 = 0;
        GetWindowThreadProcessId(hwnd, &mut pid);
        if pid != 0 && pid != probe.host_pid {
            probe.child_pid = Some(pid);
            return 0;
        }
        1
    }

    let mut probe = Probe {
        host_pid,
        child_pid: None,
    };
    unsafe {
        EnumChildWindows(
            frame_hwnd,
            Some(find_child),
            &mut probe as *mut Probe as LPARAM,
        );
    }
    probe.child_pid.and_then(process_aumid)
}

fn running_windows() -> Vec<RunningWindow> {
    unsafe extern "system" fn collect(hwnd: HWND, lparam: LPARAM) -> i32 {
        if IsWindowVisible(hwnd) == 0 {
            return 1;
        }
        if !GetWindow(hwnd, GW_OWNER).is_null() {
            return 1;
        }
        let ex_style = GetWindowLongW(hwnd, GWL_EXSTYLE) as u32;
        if (ex_style & WS_EX_TOOLWINDOW) != 0 && (ex_style & WS_EX_APPWINDOW) == 0 {
            return 1;
        }

        let len = GetWindowTextLengthW(hwnd);
        if len <= 0 {
            return 1;
        }
        let mut buf = vec![0u16; len as usize + 1];
        let copied = GetWindowTextW(hwnd, buf.as_mut_ptr(), len + 1);
        if copied <= 0 {
            return 1;
        }
        let title = String::from_utf16_lossy(&buf[..copied as usize])
            .trim()
            .to_string();
        if title.is_empty()
            || matches!(
                title.as_str(),
                "Program Manager"
                    | "Windows Input Experience"
                    | "Pavilion Top Bar"
                    | "Pavilion Dock"
                    | "Pavilion Genie"
            )
        {
            return 1;
        }

        let mut pid: u32 = 0;
        GetWindowThreadProcessId(hwnd, &mut pid);
        if pid == 0 || pid == std::process::id() {
            return 1;
        }

        let Some(raw_exe_path) = process_exe_path(pid) else {
            return 1;
        };
        let raw_stem = Path::new(&raw_exe_path)
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("App");

        if raw_stem.eq_ignore_ascii_case("textinputhost")
            || raw_stem.eq_ignore_ascii_case("shellexperiencehost")
        {
            return 1;
        }

        let (exe_path, norm_exe) = if raw_stem.eq_ignore_ascii_case("applicationframehost") {
            let Some(aumid) = resolve_uwp_aumid(hwnd, pid) else {
                return 1;
            };
            let norm = normalize_key(&aumid);
            (format!("{APPS_FOLDER_PREFIX}{aumid}"), norm)
        } else {
            (raw_exe_path.clone(), normalize_key(raw_stem))
        };

        let norm_title = normalize_key(&title);
        let minimized = IsIconic(hwnd) != 0;
        let list = &mut *(lparam as *mut Vec<RunningWindow>);
        list.push(RunningWindow {
            hwnd: hwnd as isize,
            title,
            exe_path,
            norm_exe,
            norm_title,
            minimized,
        });
        1
    }

    let mut list = Vec::with_capacity(16);
    unsafe {
        EnumWindows(Some(collect), &mut list as *mut Vec<RunningWindow> as LPARAM);
    }
    list
}

/// Menggabungkan aplikasi pinned di Taskbar Windows + aplikasi yang sedang berjalan (Win32 & UWP).
pub fn list_taskbar_items() -> Vec<TaskbarItem> {
    let windows = running_windows();
    let pinned = pinned_shortcuts();
    let mut matched_exes: HashSet<String> = HashSet::with_capacity(windows.len());
    let mut items: Vec<TaskbarItem> = Vec::with_capacity(pinned.len() + windows.len());

    // 1. Pinned apps from Windows Taskbar
    for lnk in pinned {
        let Some(label) = lnk.file_stem().and_then(|s| s.to_str()) else {
            continue;
        };
        let target = lnk.to_string_lossy().to_string();
        let norm_label = normalize_key(label);

        let matched_wins: Vec<&RunningWindow> = windows
            .iter()
            .filter(|w| {
                (!w.norm_exe.is_empty()
                    && (norm_label.contains(&w.norm_exe) || w.norm_exe.contains(&norm_label)))
                    || (!w.norm_title.is_empty()
                        && (w.norm_title.contains(&norm_label) || norm_label.contains(&w.norm_title)))
            })
            .collect();

        let (running, minimized, hwnd, win_entries) = if let Some(first) = matched_wins.first() {
            for w in &matched_wins {
                matched_exes.insert(w.exe_path.to_ascii_lowercase());
            }
            let entries = matched_wins
                .iter()
                .map(|w| WindowEntry {
                    hwnd: w.hwnd,
                    title: w.title.clone(),
                    minimized: w.minimized,
                })
                .collect();
            (true, first.minimized, Some(first.hwnd), entries)
        } else {
            (false, false, None, Vec::new())
        };

        items.push(TaskbarItem {
            id: format!("pinned:{norm_label}"),
            label: label.to_string(),
            target: target.clone(),
            icon_data_url: extract_icon_data_url(&target),
            running,
            minimized,
            pinned: true,
            hwnd,
            windows: win_entries,
        });
    }

    // 2. Running apps (Win32 & UWP) not already covered by pinned items, in STABLE insertion order
    let mut running_map: HashMap<String, Vec<RunningWindow>> = HashMap::with_capacity(windows.len());
    let mut discovered_order: Vec<String> = Vec::with_capacity(windows.len());
    for win in windows {
        let exe_key = win.exe_path.to_ascii_lowercase();
        if matched_exes.contains(&exe_key) {
            continue;
        }
        if !running_map.contains_key(&exe_key) {
            discovered_order.push(exe_key.clone());
        }
        running_map.entry(exe_key).or_default().push(win);
    }

    let ordered_keys: Vec<String> = {
        let lock = RUNNING_ORDER.get_or_init(|| Mutex::new(Vec::new()));
        let mut order = lock.lock().unwrap_or_else(|e| e.into_inner());
        order.retain(|k| running_map.contains_key(k));
        for key in discovered_order {
            if !order.contains(&key) {
                order.push(key);
            }
        }
        order.clone()
    };

    for key in ordered_keys {
        if let Some(wins) = running_map.remove(&key) {
            let Some(first) = wins.first() else { continue };
            let win_entries = wins
                .iter()
                .map(|w| WindowEntry {
                    hwnd: w.hwnd,
                    title: w.title.clone(),
                    minimized: w.minimized,
                })
                .collect();
            items.push(TaskbarItem {
                id: format!("running:{}", first.norm_exe),
                label: first.title.clone(),
                target: first.exe_path.clone(),
                icon_data_url: extract_icon_data_url(&first.exe_path),
                running: true,
                minimized: first.minimized,
                pinned: false,
                hwnd: Some(first.hwnd),
                windows: win_entries,
            });
        }
    }

    let cache = LAST_DOCK_HWNDS.get_or_init(|| Mutex::new(Vec::new()));
    if let Ok(mut hwnds) = cache.lock() {
        hwnds.clear();
        hwnds.extend(items.iter().map(|it| it.hwnd));
    }

    items
}

/// Temporarily enables WS_EX_LAYERED for smooth alpha-fade transitions and restores original style afterward.
struct LayeredFadeGuard {
    handle: HWND,
    orig_ex_style: i32,
    added_layered: bool,
}

impl LayeredFadeGuard {
    unsafe fn begin(handle: HWND, initial_alpha: u8) -> Self {
        let orig_ex_style = GetWindowLongW(handle, GWL_EXSTYLE);
        let added_layered = (orig_ex_style as u32 & WS_EX_LAYERED) == 0;
        if added_layered {
            SetWindowLongW(handle, GWL_EXSTYLE, orig_ex_style | (WS_EX_LAYERED as i32));
        }
        SetLayeredWindowAttributes(handle, 0, initial_alpha, LWA_ALPHA);
        Self {
            handle,
            orig_ex_style,
            added_layered,
        }
    }

    #[inline]
    unsafe fn set_alpha(&self, alpha: u8) {
        SetLayeredWindowAttributes(self.handle, 0, alpha, LWA_ALPHA);
    }
}

impl Drop for LayeredFadeGuard {
    fn drop(&mut self) {
        unsafe {
            if IsWindow(self.handle) != 0 {
                SetLayeredWindowAttributes(self.handle, 0, 255, LWA_ALPHA);
                if self.added_layered {
                    SetWindowLongW(self.handle, GWL_EXSTYLE, self.orig_ex_style);
                }
            }
        }
    }
}

unsafe fn is_true_fullscreen_window(handle: HWND) -> bool {
    if handle.is_null() || IsWindow(handle) == 0 || is_merged_hwnd(handle as isize) {
        return false;
    }
    let style = GetWindowLongW(handle, GWL_STYLE) as u32;
    if (style & WS_CAPTION) == WS_CAPTION || (style & WS_THICKFRAME) != 0 {
        return false;
    }
    let mut rect: RECT = zeroed();
    if GetWindowRect(handle, &mut rect) == 0 {
        return false;
    }
    (rect.right - rect.left) >= 1000 && (rect.bottom - rect.top) >= 600
}

/// Minimizes a window into its dock icon with smooth Genie warp (or instant non-blocking minimize fallback).
fn animate_minimize(raw_hwnd: isize, icon_x: i32, icon_y: i32) {
    let Some(_anim_guard) = AnimatingGuard::try_acquire(raw_hwnd) else {
        // Never drop a user minimize click if a previous animation is still finishing
        thread::spawn(move || unsafe {
            let handle = raw_hwnd as HWND;
            if IsWindow(handle) != 0 && IsIconic(handle) == 0 {
                restore_merged_titlebar(raw_hwnd);
                ShowWindowAsync(handle, SW_MINIMIZE);
            }
        });
        return;
    };

    thread::spawn(move || unsafe {
        let _anim_guard = _anim_guard;
        let handle = raw_hwnd as HWND;
        if IsWindow(handle) == 0 {
            return;
        }

        let is_fullscreen = is_true_fullscreen_window(handle);

        let mut wp: WINDOWPLACEMENT = zeroed();
        wp.length = size_of::<WINDOWPLACEMENT>() as u32;
        let has_wp = GetWindowPlacement(handle, &mut wp) != 0;

        let mut start_rect: RECT = zeroed();
        let has_rect = GetWindowRect(handle, &mut start_rect) != 0;
        let was_maximized = IsZoomed(handle) != 0 || is_tucked_hwnd(raw_hwnd);

        if has_rect {
            let store = SAVED_WINDOWS.get_or_init(|| Mutex::new(HashMap::new()));
            if let Ok(mut guard) = store.lock() {
                guard.retain(|&h, _| IsWindow(h as HWND) != 0);
                guard.insert(
                    raw_hwnd,
                    SavedWindowState {
                        // Always store true screen coordinates (GetWindowRect), never
                        // WINDOWPLACEMENT.rcNormalPosition (workspace coords skewed by AppBars on dual monitors).
                        rect: start_rect,
                        was_maximized,
                        hmon: MonitorFromWindow(handle, MONITOR_DEFAULTTONEAREST) as isize,
                    },
                );
            }
        }

        // Skip Genie software overlay for true fullscreen apps (DirectX/F11) to avoid GPU stalls or stuck overlays
        if !is_fullscreen && crate::genie::is_genie_enabled() {
            if let Some(snap) = crate::genie::capture_window(raw_hwnd) {
                let _dwm_guard = crate::genie::DwmTransitionSuppressGuard::acquire(raw_hwnd);
                let snap_anim = snap.clone();
                crate::genie::store_snapshot(raw_hwnd, snap);
                crate::shell::peek_dock(900);
                let ok = crate::genie::play_genie_with_hooks(
                    &snap_anim,
                    icon_x,
                    icon_y,
                    false,
                    || unsafe {
                        // Untuck/restore titlebar BEFORE minimizing while window is still on its real monitor
                        // (calling untuck after SW_MINIMIZE reads -32000,-32000 and teleports tucked apps like Gemini to Monitor 1).
                        restore_merged_titlebar(raw_hwnd);
                        ShowWindowAsync(handle, SW_MINIMIZE);
                    },
                    || {},
                );
                if ok {
                    return;
                }
            }
        }

        // Instant, non-blocking minimize fallback (untuck BEFORE SW_MINIMIZE)
        restore_merged_titlebar(raw_hwnd);
        ShowWindowAsync(handle, SW_MINIMIZE);
    });
}

/// Restores a minimized window out of its dock icon with reverse Genie warp (or instant restore fallback).
fn animate_restore(raw_hwnd: isize, icon_x: i32, icon_y: i32, click_cursor: POINT) {
    let Some(_anim_guard) = AnimatingGuard::try_acquire(raw_hwnd) else {
        // Never leave a minimized window stuck if a previous animation is still finishing
        thread::spawn(move || unsafe {
            let handle = raw_hwnd as HWND;
            if IsWindow(handle) != 0 {
                if IsIconic(handle) != 0 {
                    ShowWindowAsync(handle, SW_RESTORE);
                } else if IsWindowVisible(handle) == 0 {
                    ShowWindowAsync(handle, SW_SHOW);
                }
                force_foreground_window(handle);
            }
        });
        return;
    };

    thread::spawn(move || unsafe {
        let _anim_guard = _anim_guard;
        let handle = raw_hwnd as HWND;
        if IsWindow(handle) == 0 {
            return;
        }

        let saved = SAVED_WINDOWS
            .get_or_init(|| Mutex::new(HashMap::new()))
            .lock()
            .ok()
            .and_then(|mut guard| guard.remove(&raw_hwnd));

        let mut wp: WINDOWPLACEMENT = zeroed();
        wp.length = size_of::<WINDOWPLACEMENT>() as u32;
        let has_wp = GetWindowPlacement(handle, &mut wp) != 0;

        let (target_rect, should_maximize, saved_hmon) = match saved {
            Some(state) => (state.rect, state.was_maximized, state.hmon),
            None if has_wp => (wp.rcNormalPosition, (wp.flags & 0x0002) != 0, 0),
            None => {
                force_foreground_window(handle);
                return;
            }
        };

        // Compare click-time cursor monitor against the exact monitor handle captured
        // before minimize (or MonitorFromWindow fallback), avoiding rcNormalPosition drift
        // across asymmetric multi-monitor layouts.
        let active_hmon = MonitorFromPoint(click_cursor, MONITOR_DEFAULTTONEAREST);
        let win_hmon = if saved_hmon != 0 {
            saved_hmon as HMONITOR
        } else {
            MonitorFromWindow(handle, MONITOR_DEFAULTTONEAREST)
        };
        let calc_dest = |hmon: HMONITOR, maximize: bool| -> Option<RECT> {
            unsafe {
                if hmon.is_null() {
                    return None;
                }
                let mut mi: MONITORINFO = zeroed();
                mi.cbSize = size_of::<MONITORINFO>() as u32;
                if GetMonitorInfoW(hmon, &mut mi) == 0 {
                    return None;
                }
                let work = mi.rcWork;
                let work_w = (work.right - work.left).max(200);
                let work_h = (work.bottom - work.top).max(150);
                if maximize {
                    Some(work)
                } else {
                    let orig_w = (target_rect.right - target_rect.left).max(400);
                    let orig_h = (target_rect.bottom - target_rect.top).max(300);
                    let w = orig_w.min(work_w);
                    let h = orig_h.min(work_h);
                    let left = work.left + (work_w - w) / 2;
                    let top = work.top + (work_h - h) / 2;
                    Some(RECT {
                        left,
                        top,
                        right: left + w,
                        bottom: top + h,
                    })
                }
            }
        };

        let mut move_to_rect: Option<RECT> = None;
        if IsIconic(handle) != 0 && !active_hmon.is_null() && !win_hmon.is_null() && active_hmon != win_hmon {
            move_to_rect = calc_dest(active_hmon, should_maximize);
        }
        let effective_rect = move_to_rect.unwrap_or(target_rect);

        let do_restore = |wait_for_dwm: bool| unsafe {
            let was_iconic = IsIconic(handle) != 0;
            if was_iconic {
                // When moving a minimized window across monitors, use SW_SHOWNORMAL
                // so Windows clears WPF_RESTORETOMAXIMIZED instead of snapping maximized
                // Chromium/Electron apps (e.g. Gemini) back to the old monitor.
                ShowWindowAsync(handle, if move_to_rect.is_some() { SW_SHOWNORMAL } else { SW_RESTORE });
            } else if should_maximize {
                ShowWindowAsync(handle, SW_MAXIMIZE);
            } else {
                ShowWindowAsync(handle, SW_RESTORE);
            }
            if was_iconic {
                let max_iters = if move_to_rect.is_some() || wait_for_dwm { 25 } else { 10 };
                for _ in 0..max_iters {
                    if IsIconic(handle) == 0 && (move_to_rect.is_none() || IsZoomed(handle) == 0) {
                        break;
                    }
                    thread::sleep(Duration::from_millis(8));
                }
            }
            // Verify against the REAL live monitor handle after un-minimizing
            // (fixes externally-minimized windows at -32000,-32000 where saved_hmon == 0).
            let live_hmon = MonitorFromWindow(handle, MONITOR_DEFAULTTONEAREST);
            let needs_move = was_iconic
                && !active_hmon.is_null()
                && !live_hmon.is_null()
                && (move_to_rect.is_some() || live_hmon != active_hmon);
            if needs_move {
                let was_zoomed = IsZoomed(handle) != 0;
                if was_zoomed {
                    ShowWindowAsync(handle, SW_SHOWNORMAL);
                    for _ in 0..15 {
                        if IsZoomed(handle) == 0 {
                            break;
                        }
                        thread::sleep(Duration::from_millis(8));
                    }
                }
                let final_max = should_maximize || was_zoomed;
                // Always place unmaximized rect strictly inside active_hmon first so Windows
                // commits the target monitor before SW_MAXIMIZE (prevents snapping back to old monitor).
                if let Some(dest) = calc_dest(active_hmon, false) {
                    let dw = (dest.right - dest.left).max(200);
                    let dh = (dest.bottom - dest.top).max(150);
                    SetWindowPos(
                        handle,
                        std::ptr::null_mut(),
                        dest.left,
                        dest.top,
                        dw,
                        dh,
                        SWP_NOZORDER | SWP_NOACTIVATE,
                    );
                    if final_max {
                        thread::sleep(Duration::from_millis(50));
                        ShowWindowAsync(handle, SW_MAXIMIZE);
                    }
                }
            }
            force_foreground_window(handle);
        };

        let rect_valid = effective_rect.left > -10000
            && effective_rect.top > -10000
            && effective_rect.right > effective_rect.left + 40
            && effective_rect.bottom > effective_rect.top + 40;
        if rect_valid && !is_true_fullscreen_window(handle) && crate::genie::is_genie_enabled() {
            if let Some(mut snap) = crate::genie::take_snapshot(raw_hwnd) {
                let _dwm_guard = crate::genie::DwmTransitionSuppressGuard::acquire(raw_hwnd);
                snap.rect = effective_rect;
                let ok = crate::genie::play_genie_with_hooks(
                    &snap,
                    icon_x,
                    icon_y,
                    true,
                    || {},
                    || {
                        do_restore(true);
                    },
                );
                if ok {
                    return;
                }
            }
        }

        // Instant, 100%-reliable non-blocking restore
        do_restore(false);
    });
}

pub(crate) fn force_foreground_hwnd(raw_hwnd: isize) {
    if raw_hwnd != 0 {
        unsafe { force_foreground_window(raw_hwnd as HWND); }
    }
}

/// Reliably brings any window to the foreground, bypassing Windows 10/11 Foreground Lock.
unsafe fn force_foreground_window(handle: HWND) {
    if IsWindow(handle) == 0 {
        return;
    }
    if IsIconic(handle) != 0 {
        ShowWindowAsync(handle, SW_RESTORE);
    } else if IsWindowVisible(handle) == 0 {
        ShowWindowAsync(handle, SW_SHOW);
    }

    AllowSetForegroundWindow(ASFW_ANY);

    let fg = GetForegroundWindow();
    if fg == handle {
        return;
    }

    let my_tid = GetCurrentThreadId();
    let fg_tid = if !fg.is_null() {
        GetWindowThreadProcessId(fg, std::ptr::null_mut())
    } else {
        0
    };
    let target_tid = GetWindowThreadProcessId(handle, std::ptr::null_mut());

    let attached_fg = fg_tid != 0 && fg_tid != my_tid && AttachThreadInput(my_tid, fg_tid, 1) != 0;
    let attached_target = target_tid != 0
        && target_tid != my_tid
        && target_tid != fg_tid
        && AttachThreadInput(my_tid, target_tid, 1) != 0;

    BringWindowToTop(handle);
    let ok = SetForegroundWindow(handle);
    if ok == 0 && GetForegroundWindow() != handle {
        // Harmless Alt key-up pulse unlocks foreground focus on strict Windows 11 builds
        keybd_event(VK_MENU as u8, 0, KEYEVENTF_EXTENDEDKEY, 0);
        keybd_event(VK_MENU as u8, 0, KEYEVENTF_EXTENDEDKEY | KEYEVENTF_KEYUP, 0);
        BringWindowToTop(handle);
        SetForegroundWindow(handle);
    }

    if attached_target {
        AttachThreadInput(my_tid, target_tid, 0);
    }
    if attached_fg {
        AttachThreadInput(my_tid, fg_tid, 0);
    }
}

/// Toggle minimize/restore dengan animasi ke posisi ikon dock, fokus jendela, atau launch aplikasi.
pub fn activate_item(
    target: &str,
    hwnd: Option<isize>,
    icon_x: Option<i32>,
    icon_y: Option<i32>,
) -> Result<&'static str, String> {
    if let Some(raw_hwnd) = hwnd {
        let handle = raw_hwnd as HWND;
        unsafe {
            if IsWindow(handle) != 0 && (IsWindowVisible(handle) != 0 || IsIconic(handle) != 0) {
                // UIPI guard: standard-user ShowWindowAsync / Genie PrintWindow are silently dropped on
                // elevated windows (e.g. Task Manager). Re-invoke via Windows Shell broker instead.
                if is_hwnd_blocked_by_uipi(handle) {
                    let mut pid: u32 = 0;
                    GetWindowThreadProcessId(handle, &mut pid);
                    let launch_target = process_exe_path(pid)
                        .filter(|p| !p.is_empty())
                        .unwrap_or_else(|| target.to_string());
                    let _com = StaComGuard::enter();
                    let verb = wide("open");
                    let file = wide(&launch_target);
                    let res = ShellExecuteW(
                        std::ptr::null_mut(),
                        verb.as_ptr(),
                        file.as_ptr(),
                        std::ptr::null(),
                        std::ptr::null(),
                        SW_SHOWNORMAL,
                    );
                    if res as isize > 32 {
                        return Ok("focused");
                    }
                    force_foreground_window(handle);
                    return Ok("focused");
                }

                let (default_x, default_y) = crate::shell::dock_center_point();
                let ix = icon_x.unwrap_or(default_x);
                let iy = icon_y.unwrap_or(default_y);

                if IsIconic(handle) != 0 {
                    let mut click_cursor = POINT { x: ix, y: iy };
                    let _ = GetCursorPos(&mut click_cursor);
                    animate_restore(raw_hwnd, ix, iy, click_cursor);
                    return Ok("restored");
                }

                let fg = GetForegroundWindow();
                let mut fg_pid: u32 = 0;
                if !fg.is_null() {
                    GetWindowThreadProcessId(fg, &mut fg_pid);
                }
                let fg_is_pavilion = fg_pid != 0 && fg_pid == std::process::id();
                let is_active = fg == handle
                    || (fg_is_pavilion && crate::genie::last_active_hwnd() == raw_hwnd);

                if is_active {
                    animate_minimize(raw_hwnd, ix, iy);
                    return Ok("minimized");
                }

                force_foreground_window(handle);
                return Ok("focused");
            }
        }
    }

    let _com = StaComGuard::enter();
    let verb = wide("open");
    let result = if target.starts_with(APPS_FOLDER_PREFIX) {
        let explorer = wide("explorer.exe");
        let args = wide(target);
        unsafe {
            ShellExecuteW(
                std::ptr::null_mut(),
                verb.as_ptr(),
                explorer.as_ptr(),
                args.as_ptr(),
                std::ptr::null(),
                SW_SHOWNORMAL,
            )
        }
    } else {
        let file = wide(target);
        unsafe {
            ShellExecuteW(
                std::ptr::null_mut(),
                verb.as_ptr(),
                file.as_ptr(),
                std::ptr::null(),
                std::ptr::null(),
                SW_SHOWNORMAL,
            )
        }
    };

    if result as isize > 32 {
        Ok("launched")
    } else {
        Err(format!("Could not launch '{target}'"))
    }
}


/* -------------------------------------------------------------------------- */
/* Active Window Controls & Hybrid Maximized Title Bar Merge                  */
/* -------------------------------------------------------------------------- */

static MERGED_HWNDS: OnceLock<Mutex<HashMap<isize, i32>>> = OnceLock::new();

pub(crate) fn exe_path_for_hwnd(raw_hwnd: isize) -> Option<String> {
    if raw_hwnd == 0 {
        return None;
    }
    unsafe {
        let hwnd = raw_hwnd as HWND;
        let mut pid: u32 = 0;
        GetWindowThreadProcessId(hwnd, &mut pid);
        if pid == 0 || pid == std::process::id() {
            return None;
        }
        let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
        if handle.is_null() {
            return None;
        }
        let mut buf = [0u16; 512];
        let mut len = buf.len() as u32;
        let ok = QueryFullProcessImageNameW(handle, 0, buf.as_mut_ptr(), &mut len);
        CloseHandle(handle);
        if ok == 0 || len == 0 {
            return None;
        }
        Some(String::from_utf16_lossy(&buf[..len as usize]))
    }
}

pub(crate) fn active_window_icon_for_hwnd(raw_hwnd: isize) -> Option<String> {
    let path = exe_path_for_hwnd(raw_hwnd)?;
    extract_icon_for_path(&path)
}

fn exe_stem_for_hwnd(hwnd: HWND) -> Option<String> {
    unsafe {
        let mut pid: u32 = 0;
        GetWindowThreadProcessId(hwnd, &mut pid);
        if pid == 0 {
            return None;
        }
        let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
        if handle.is_null() {
            return None;
        }
        let mut buf = [0u16; 512];
        let mut len = buf.len() as u32;
        let ok = QueryFullProcessImageNameW(handle, 0, buf.as_mut_ptr(), &mut len);
        CloseHandle(handle);
        if ok == 0 || len == 0 {
            return None;
        }
        let full = String::from_utf16_lossy(&buf[..len as usize]);
        Path::new(&full)
            .file_stem()
            .and_then(|s| s.to_str())
            .map(|s| s.to_ascii_lowercase())
    }
}

fn is_tabbed_custom_titlebar_app(stem: &str) -> bool {
    matches!(
        stem,
        "chrome"
            | "msedge"
            | "brave"
            | "firefox"
            | "opera"
            | "vivaldi"
            | "arc"
            | "zen"
            | "waterfox"
            | "thorium"
            | "floorp"
            | "explorer"
            | "code"
            | "cursor"
            | "windsurf"
            | "discord"
            | "spotify"
            | "slack"
            | "teams"
            | "ms-teams"
            | "windowsterminal"
            | "wt"
            | "notion"
            | "figma"
            | "adobe premiere pro"
            | "photoshop"
            | "obs64"
            | "applicationframehost"
            | "notepad"
            | "mspaint"
            | "whatsapp"
            | "telegram"
            | "steam"
            | "steamwebhelper"
            | "obsidian"
            | "postman"
            | "blender"
            | "resolve"
            | "zed"
    )
}

fn resolve_active_target_hwnd() -> Option<isize> {
    unsafe {
        let fg = GetForegroundWindow();
        if !fg.is_null() && IsWindow(fg) != 0 {
            let mut pid: u32 = 0;
            GetWindowThreadProcessId(fg, &mut pid);
            if pid != 0 && pid != std::process::id() {
                let ex = GetWindowLongW(fg, GWL_EXSTYLE) as u32;
                if (ex & WS_EX_TOOLWINDOW) == 0 {
                    return Some(fg as isize);
                }
            }
        }
        let last = crate::genie::last_active_hwnd();
        if last != 0 && IsWindow(last as HWND) != 0 && IsWindowVisible(last as HWND) != 0 {
            return Some(last);
        }
    }
    None
}

pub fn control_active_window(action: &str) -> Result<(), String> {
    let Some(raw_hwnd) = resolve_active_target_hwnd() else {
        return Ok(());
    };
    let handle = raw_hwnd as HWND;
    match action {
        "minimize" => {
            let (ix, iy) = dock_icon_point_for_hwnd(raw_hwnd);
            animate_minimize(raw_hwnd, ix, iy);
        }
        "maximize" => unsafe {
            if is_tucked_hwnd(raw_hwnd) {
                untuck_window(raw_hwnd, true);
                ShowWindowAsync(handle, SW_RESTORE);
            } else if IsZoomed(handle) != 0 {
                restore_merged_titlebar(raw_hwnd);
                ShowWindowAsync(handle, SW_RESTORE);
            } else {
                ShowWindowAsync(handle, SW_MAXIMIZE);
            }
            force_foreground_window(handle);
        },
        "close" => unsafe {
            restore_merged_titlebar(raw_hwnd);
            PostMessageW(handle, WM_CLOSE, 0, 0);
        },
        _ => {}
    }
    Ok(())
}

#[derive(Clone, Copy)]
struct TuckedWindowState {
    orig_style: i32,
    orig_rect: RECT,
}

static TUCKED_HWNDS: OnceLock<Mutex<HashMap<isize, TuckedWindowState>>> = OnceLock::new();
static CUSTOM_TUCK_APPS: OnceLock<Mutex<Vec<String>>> = OnceLock::new();
static CUSTOM_TUCK_ENABLED: AtomicBool = AtomicBool::new(true);
static CUSTOM_TUCK_HEIGHT: AtomicI32 = AtomicI32::new(38);

fn is_tucked_hwnd(raw_hwnd: isize) -> bool {
    TUCKED_HWNDS
        .get()
        .and_then(|m| m.lock().ok())
        .map(|m| m.contains_key(&raw_hwnd))
        .unwrap_or(false)
}

pub fn is_merged_hwnd(raw_hwnd: isize) -> bool {
    let in_merged = MERGED_HWNDS
        .get()
        .and_then(|m| m.lock().ok())
        .map(|m| m.contains_key(&raw_hwnd))
        .unwrap_or(false);
    in_merged || is_tucked_hwnd(raw_hwnd)
}

fn is_browser_stem(stem: &str) -> bool {
    matches!(
        stem,
        "chrome" | "msedge" | "brave" | "firefox" | "opera" | "vivaldi" | "arc" | "zen" | "waterfox" | "thorium" | "floorp"
    )
}

fn window_title_lower(handle: HWND) -> String {
    unsafe {
        let len = GetWindowTextLengthW(handle);
        if len <= 0 {
            return String::new();
        }
        let mut buf = vec![0u16; (len as usize) + 1];
        let written = GetWindowTextW(handle, buf.as_mut_ptr(), buf.len() as i32);
        if written <= 0 {
            return String::new();
        }
        String::from_utf16_lossy(&buf[..written as usize]).to_ascii_lowercase()
    }
}

fn matches_custom_tuck_app(handle: HWND, stem: &str) -> bool {
    let list = CUSTOM_TUCK_APPS.get_or_init(|| Mutex::new(vec!["gemini".to_string(), "afterfx".to_string()]));
    let entries: Vec<String> = list.lock().map(|g| g.clone()).unwrap_or_default();
    if entries.is_empty() {
        return false;
    }
    let low_stem = stem.to_ascii_lowercase();
    if !low_stem.is_empty() && entries.iter().any(|e| e == &low_stem) {
        return true;
    }
    let title = window_title_lower(handle);
    if title.is_empty() {
        return false;
    }
    // Avoid accidentally tucking a normal tabbed browser window whose active tab happens to contain the keyword
    if is_browser_stem(&low_stem) {
        let looks_like_tabbed_browser = title.ends_with(" - google chrome")
            || title.ends_with(" - microsoft edge")
            || title.ends_with(" - microsoft\u{200b} edge")
            || title.ends_with(" - brave")
            || title.ends_with(" - vivaldi")
            || title.ends_with(" - opera")
            || title.ends_with(" - arc")
            || title.ends_with(" - mozilla firefox")
            || title.ends_with(" - zen browser");
        if looks_like_tabbed_browser {
            return false;
        }
    }
    entries.iter().any(|e| !e.is_empty() && title.contains(e.as_str()))
}

fn apply_tuck_geometry(handle: HWND, logical_height: i32) {
    unsafe {
        if IsWindow(handle) == 0 {
            return;
        }
        let hmon = MonitorFromWindow(handle, MONITOR_DEFAULTTONEAREST);
        if hmon.is_null() {
            return;
        }
        let mut mi: MONITORINFO = zeroed();
        mi.cbSize = size_of::<MONITORINFO>() as u32;
        if GetMonitorInfoW(hmon, &mut mi) == 0 {
            return;
        }
        let dpi = {
            let d = GetDpiForWindow(handle);
            if d >= 72 { d } else { 96 }
        };
        let tuck_px = ((logical_height.clamp(20, 72) as f64) * (dpi as f64) / 96.0).round() as i32;
        let work = mi.rcWork;
        let w = (work.right - work.left).max(100);
        let h = (work.bottom - work.top).max(100) + tuck_px;
        SetWindowPos(
            handle,
            std::ptr::null_mut(),
            work.left,
            work.top - tuck_px,
            w,
            h,
            SWP_FRAMECHANGED | SWP_NOZORDER | SWP_NOACTIVATE,
        );
        // Clip the tucked top strip so it never bleeds onto an upper monitor in multi-monitor setups
        let rgn = CreateRectRgn(0, tuck_px, w, h);
        if !rgn.is_null() {
            if SetWindowRgn(handle, rgn, 1) == 0 {
                DeleteObject(rgn as _);
            }
        }
    }
}

fn tuck_window(raw_hwnd: isize) {
    let handle = raw_hwnd as HWND;
    unsafe {
        if IsWindow(handle) == 0 {
            return;
        }
        let style = GetWindowLongW(handle, GWL_STYLE);
        let mut rect: RECT = zeroed();
        let _ = GetWindowRect(handle, &mut rect);
        let map = TUCKED_HWNDS.get_or_init(|| Mutex::new(HashMap::new()));
        if let Ok(mut m) = map.lock() {
            m.entry(raw_hwnd).or_insert(TuckedWindowState {
                orig_style: style,
                orig_rect: rect,
            });
        }
        let stripped = (style as u32 & !(WS_MAXIMIZE | WS_CAPTION | WS_THICKFRAME)) as i32;
        SetWindowLongW(handle, GWL_STYLE, stripped);
        apply_tuck_geometry(handle, CUSTOM_TUCK_HEIGHT.load(Ordering::Relaxed));
    }
}

fn untuck_window(raw_hwnd: isize, unmaximize: bool) {
    let map = TUCKED_HWNDS.get_or_init(|| Mutex::new(HashMap::new()));
    let saved = map.lock().ok().and_then(|mut m| m.remove(&raw_hwnd));
    if let Some(state) = saved {
        let handle = raw_hwnd as HWND;
        unsafe {
            if IsWindow(handle) != 0 {
                SetWindowRgn(handle, std::ptr::null_mut(), 1);
                let restore_style = if unmaximize {
                    (state.orig_style as u32 & !WS_MAXIMIZE) as i32
                } else {
                    state.orig_style
                };
                SetWindowLongW(handle, GWL_STYLE, restore_style);

                // Resolve monitor work area so the restored window never overlaps the Top Bar
                let hmon = MonitorFromWindow(handle, MONITOR_DEFAULTTONEAREST);
                let mut mi: MONITORINFO = zeroed();
                mi.cbSize = size_of::<MONITORINFO>() as u32;
                let has_mon = !hmon.is_null() && GetMonitorInfoW(hmon, &mut mi) != 0;

                if unmaximize {
                    let mut x = state.orig_rect.left;
                    let mut y = state.orig_rect.top;
                    let mut w = (state.orig_rect.right - state.orig_rect.left).max(200);
                    let mut h = (state.orig_rect.bottom - state.orig_rect.top).max(150);
                    if has_mon {
                        let work = mi.rcWork;
                        let work_w = (work.right - work.left).max(200);
                        let work_h = (work.bottom - work.top).max(150);
                        // If orig_rect was maximized or extended above the Top Bar, fall back to a clean centered rect
                        if w >= work_w - 8 && h >= work_h - 8 {
                            w = (work_w * 4 / 5).max(400).min(work_w);
                            h = (work_h * 4 / 5).max(300).min(work_h);
                            x = work.left + (work_w - w) / 2;
                            y = work.top + (work_h - h) / 2;
                        } else {
                            w = w.min(work_w);
                            h = h.min(work_h);
                            if y < work.top { y = work.top; }
                            if y + h > work.bottom { y = (work.bottom - h).max(work.top); }
                            if x < work.left { x = work.left; }
                            if x + w > work.right { x = (work.right - w).max(work.left); }
                        }
                    }
                    SetWindowPos(
                        handle,
                        std::ptr::null_mut(),
                        x,
                        y,
                        w,
                        h,
                        SWP_FRAMECHANGED | SWP_NOZORDER | SWP_NOACTIVATE,
                    );
                } else {
                    let mut cur: RECT = zeroed();
                    let _ = GetWindowRect(handle, &mut cur);
                    let is_valid_screen = IsIconic(handle) == 0 && cur.left > -10000 && cur.top > -10000;
                    if is_valid_screen && has_mon && cur.top < mi.rcWork.top {
                        let work = mi.rcWork;
                        let w = (cur.right - cur.left).min(work.right - work.left).max(200);
                        let h = (cur.bottom - cur.top).min(work.bottom - work.top).max(150);
                        SetWindowPos(
                            handle,
                            std::ptr::null_mut(),
                            work.left,
                            work.top,
                            w,
                            h,
                            SWP_FRAMECHANGED | SWP_NOZORDER | SWP_NOACTIVATE,
                        );
                    } else {
                        SetWindowPos(
                            handle,
                            std::ptr::null_mut(),
                            0,
                            0,
                            0,
                            0,
                            SWP_FRAMECHANGED | SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE,
                        );
                    }
                }
            }
        }
    }
}

pub fn set_custom_tuck_config(enabled: bool, apps: Vec<String>, height_px: i32) {
    let clamped_h = height_px.clamp(20, 72);
    CUSTOM_TUCK_ENABLED.store(enabled, Ordering::Relaxed);
    CUSTOM_TUCK_HEIGHT.store(clamped_h, Ordering::Relaxed);
    let cleaned: Vec<String> = apps
        .into_iter()
        .map(|s| {
            let low = s.trim().to_ascii_lowercase();
            low.strip_suffix(".exe").unwrap_or(&low).to_string()
        })
        .filter(|s| !s.is_empty())
        .collect();
    let list = CUSTOM_TUCK_APPS.get_or_init(|| Mutex::new(vec!["gemini".to_string(), "afterfx".to_string()]));
    if let Ok(mut guard) = list.lock() {
        *guard = cleaned;
    }

    let map = TUCKED_HWNDS.get_or_init(|| Mutex::new(HashMap::new()));
    let current_tucked: Vec<isize> = map
        .lock()
        .ok()
        .map(|m| m.keys().copied().collect())
        .unwrap_or_default();

    for h in current_tucked {
        let hw = h as HWND;
        let stem = exe_stem_for_hwnd(hw).unwrap_or_default();
        if !enabled || !matches_custom_tuck_app(hw, &stem) {
            untuck_window(h, false);
        } else {
            apply_tuck_geometry(hw, clamped_h);
        }
    }
}

fn restore_merged_titlebar(raw_hwnd: isize) {
    untuck_window(raw_hwnd, false);
    let map = MERGED_HWNDS.get_or_init(|| Mutex::new(HashMap::new()));
    let orig_style = map.lock().ok().and_then(|mut m| m.remove(&raw_hwnd));
    if let Some(style) = orig_style {
        let handle = raw_hwnd as HWND;
        unsafe {
            if IsWindow(handle) != 0 {
                SetWindowLongW(handle, GWL_STYLE, style);
                SetWindowPos(
                    handle,
                    std::ptr::null_mut(),
                    0,
                    0,
                    0,
                    0,
                    SWP_FRAMECHANGED | SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE,
                );
            }
        }
    }
}

pub fn restore_all_merged_titlebars() {
    let tucked_map = TUCKED_HWNDS.get_or_init(|| Mutex::new(HashMap::new()));
    let tucked_keys: Vec<isize> = tucked_map
        .lock()
        .ok()
        .map(|m| m.keys().copied().collect())
        .unwrap_or_default();
    for h in tucked_keys {
        untuck_window(h, false);
    }

    let map = MERGED_HWNDS.get_or_init(|| Mutex::new(HashMap::new()));
    let entries: Vec<(isize, i32)> = map
        .lock()
        .ok()
        .map(|mut m| m.drain().collect())
        .unwrap_or_default();
    for (raw_hwnd, style) in entries {
        let handle = raw_hwnd as HWND;
        unsafe {
            if IsWindow(handle) != 0 {
                SetWindowLongW(handle, GWL_STYLE, style);
                SetWindowPos(
                    handle,
                    std::ptr::null_mut(),
                    0,
                    0,
                    0,
                    0,
                    SWP_FRAMECHANGED | SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE,
                );
            }
        }
    }
}

/// Syncs hybrid maximized titlebar behavior:
/// - Custom-tuck whitelisted apps (e.g. Gemini PWA, Spotify, WhatsApp): tuck custom titlebar behind Top Bar.
/// - Non-tabbed Win32 maximized windows: strip WS_CAPTION while maximized (restored on un-maximize/exit).
/// - Tabbed custom-titlebar maximized windows (Chrome/Edge/Explorer/VS Code/etc.): auto-hide Top Bar with top-edge peek.
/// Returns (has_active_window, is_maximized, is_merged).
static EXCLUDED_TITLEBAR_APPS: OnceLock<Mutex<Vec<String>>> = OnceLock::new();

pub fn set_excluded_titlebar_apps(apps: Vec<String>) {
    let cleaned: Vec<String> = apps
        .into_iter()
        .map(|s| {
            let low = s.trim().to_ascii_lowercase();
            low.strip_suffix(".exe").unwrap_or(&low).to_string()
        })
        .filter(|s| !s.is_empty())
        .collect();
    let list = EXCLUDED_TITLEBAR_APPS.get_or_init(|| Mutex::new(Vec::new()));
    if let Ok(mut guard) = list.lock() {
        *guard = cleaned;
    }
    // Restore any already-merged window that is now excluded
    let map = MERGED_HWNDS.get_or_init(|| Mutex::new(HashMap::new()));
    let to_restore: Vec<isize> = map
        .lock()
        .ok()
        .map(|m| {
            m.keys()
                .copied()
                .filter(|&h| {
                    let stem = exe_stem_for_hwnd(h as HWND).unwrap_or_default();
                    is_excluded_titlebar_app(&stem)
                })
                .collect()
        })
        .unwrap_or_default();
    for h in to_restore {
        restore_merged_titlebar(h);
    }
}

fn is_excluded_titlebar_app(stem: &str) -> bool {
    if stem.is_empty() {
        return false;
    }
    let low = stem.to_ascii_lowercase();
    let list = EXCLUDED_TITLEBAR_APPS.get_or_init(|| Mutex::new(Vec::new()));
    list.lock()
        .map(|g| g.iter().any(|x| x == &low))
        .unwrap_or(false)
}

pub fn sync_maximized_titlebar(
    fg_hwnd: isize,
    is_fs: bool,
    merge_enabled: bool,
    autohide_tabbed: bool,
) -> (bool, bool, bool) {
    // Clean up any previously merged or tucked windows that are no longer valid or minimized
    if !merge_enabled {
        restore_all_merged_titlebars();
    } else {
        let map = MERGED_HWNDS.get_or_init(|| Mutex::new(HashMap::new()));
        let stale: Vec<isize> = map
            .lock()
            .ok()
            .map(|m| {
                m.keys()
                    .copied()
                    .filter(|&h| unsafe {
                        let hw = h as HWND;
                        IsWindow(hw) == 0 || IsZoomed(hw) == 0 || IsIconic(hw) != 0
                    })
                    .collect()
            })
            .unwrap_or_default();
        for h in stale {
            restore_merged_titlebar(h);
        }

        let tmap = TUCKED_HWNDS.get_or_init(|| Mutex::new(HashMap::new()));
        let stale_tucked: Vec<isize> = tmap
            .lock()
            .ok()
            .map(|m| {
                m.keys()
                    .copied()
                    .filter(|&h| unsafe {
                        let hw = h as HWND;
                        IsWindow(hw) == 0 || IsIconic(hw) != 0
                    })
                    .collect()
            })
            .unwrap_or_default();
        for h in stale_tucked {
            untuck_window(h, false);
        }
    }

    let Some(target) = resolve_active_target_hwnd() else {
        crate::shell::set_topbar_tabbed_hide(false);
        return (false, false, false);
    };
    let handle = target as HWND;

    unsafe {
        // Ignore Desktop ("Program Manager" / WorkerW)
        let title_len = GetWindowTextLengthW(handle);
        if title_len <= 0 {
            crate::shell::set_topbar_tabbed_hide(false);
            return (false, false, false);
        }

        let is_tucked = is_tucked_hwnd(target);
        let maximized = (IsZoomed(handle) != 0 || is_tucked) && IsIconic(handle) == 0;
        let is_fg_target = fg_hwnd == target;

        if maximized && !is_fs && is_fg_target && !is_animating_hwnd(target) && !is_hwnd_blocked_by_uipi(handle) {
            let stem = exe_stem_for_hwnd(handle).unwrap_or_default();
            if is_tucked {
                crate::shell::set_topbar_tabbed_hide(false);
            } else if merge_enabled
                && CUSTOM_TUCK_ENABLED.load(Ordering::Relaxed)
                && !is_excluded_titlebar_app(&stem)
                && matches_custom_tuck_app(handle, &stem)
            {
                crate::shell::set_topbar_tabbed_hide(false);
                tuck_window(target);
            } else if is_tabbed_custom_titlebar_app(&stem) {
                crate::shell::set_topbar_tabbed_hide(autohide_tabbed);
            } else {
                crate::shell::set_topbar_tabbed_hide(false);
                if merge_enabled && !is_excluded_titlebar_app(&stem) {
                    let style = GetWindowLongW(handle, GWL_STYLE);
                    if (style as u32 & WS_CAPTION) == WS_CAPTION {
                        let map = MERGED_HWNDS.get_or_init(|| Mutex::new(HashMap::new()));
                        if let Ok(mut m) = map.lock() {
                            m.entry(target).or_insert(style);
                        }
                        let stripped = (style as u32 & !WS_CAPTION) as i32;
                        SetWindowLongW(handle, GWL_STYLE, stripped);
                        SetWindowPos(
                            handle,
                            std::ptr::null_mut(),
                            0,
                            0,
                            0,
                            0,
                            SWP_FRAMECHANGED | SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE,
                        );
                    }
                }
            }
        } else if !maximized {
            crate::shell::set_topbar_tabbed_hide(false);
        }

        let merged = is_merged_hwnd(target);
        (true, maximized, merged)
    }
}

/// Periodically removes dead or externally-restored HWNDs from SAVED_WINDOWS and TUCKED_HWNDS
/// so stale entries never accumulate when apps are restored via Alt+Tab or closed externally.
pub fn prune_stale_windows() {
    if let Some(store) = SAVED_WINDOWS.get() {
        if let Ok(mut guard) = store.lock() {
            guard.retain(|&raw_hwnd, _| unsafe {
                let hw = raw_hwnd as HWND;
                IsWindow(hw) != 0 && IsIconic(hw) != 0
            });
        }
    }
    if let Some(tmap) = TUCKED_HWNDS.get() {
        if let Ok(mut guard) = tmap.lock() {
            guard.retain(|&raw_hwnd, _| unsafe { IsWindow(raw_hwnd as HWND) != 0 });
        }
    }
}
