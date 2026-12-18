use std::collections::hash_map::DefaultHasher;
use std::collections::{HashMap, HashSet};
use std::ffi::OsStr;
use std::hash::{Hash, Hasher};
use std::mem::{size_of, zeroed};
use std::os::windows::ffi::OsStrExt;
use std::path::{Path, PathBuf};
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
use windows::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED};
use windows::Win32::UI::Shell::{
    IShellItemImageFactory, SHCreateItemFromParsingName, SIIGBF_BIGGERSIZEOK, SIIGBF_ICONONLY,
};
use windows_sys::Win32::Foundation::{CloseHandle, ERROR_SUCCESS, HWND, LPARAM, RECT};
use windows_sys::Win32::Graphics::Gdi::{
    CreateCompatibleDC, DeleteDC, DeleteObject, GetDIBits, GetObjectW, BITMAP, BITMAPINFO,
    BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS, RGBQUAD,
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
    DestroyIcon, EnumChildWindows, EnumWindows, GetForegroundWindow, GetIconInfo, GetWindow,
    GetWindowLongW, GetWindowPlacement, GetWindowRect, GetWindowTextLengthW, GetWindowTextW,
    AllowSetForegroundWindow, BringWindowToTop, GetWindowThreadProcessId,
    IsIconic, IsWindow, IsWindowVisible, IsZoomed, SetForegroundWindow, ASFW_ANY,
    SetLayeredWindowAttributes, SetWindowLongW, SetWindowPlacement, SetWindowPos, ShowWindow,
    PostMessageW, GWL_EXSTYLE, GWL_STYLE, GW_OWNER, ICONINFO, LWA_ALPHA, SWP_FRAMECHANGED, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SWP_NOZORDER, SW_HIDE, SW_MAXIMIZE, WM_CLOSE, WS_CAPTION,
    SW_MINIMIZE, SW_RESTORE, SW_SHOW, SW_SHOWMINNOACTIVE, SW_SHOWNOACTIVATE, SW_SHOWNORMAL,
    WINDOWPLACEMENT, WS_EX_APPWINDOW, WS_EX_LAYERED, WS_EX_TOOLWINDOW,
};

const APPS_FOLDER_PREFIX: &str = "shell:AppsFolder\\";
const ANIM_FRAMES: u32 = 18;
const ANIM_FRAME_SLEEP: Duration = Duration::from_millis(10);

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
}

const MAX_ICON_CACHE: usize = 128;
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
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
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
            guard.clear();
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

        let matched = windows.iter().find(|w| {
            (!w.norm_exe.is_empty()
                && (norm_label.contains(&w.norm_exe) || w.norm_exe.contains(&norm_label)))
                || (!w.norm_title.is_empty()
                    && (w.norm_title.contains(&norm_label) || norm_label.contains(&w.norm_title)))
        });

        let (running, minimized, hwnd) = match matched {
            Some(win) => {
                matched_exes.insert(win.exe_path.to_ascii_lowercase());
                (true, win.minimized, Some(win.hwnd))
            }
            None => (false, false, None),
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
        });
    }

    // 2. Running apps (Win32 & UWP) not already covered by pinned items, in STABLE insertion order
    let mut running_map: HashMap<String, RunningWindow> = HashMap::with_capacity(windows.len());
    let mut discovered_order: Vec<String> = Vec::with_capacity(windows.len());
    for win in windows {
        let exe_key = win.exe_path.to_ascii_lowercase();
        if matched_exes.contains(&exe_key) || running_map.contains_key(&exe_key) {
            continue;
        }
        discovered_order.push(exe_key.clone());
        running_map.insert(exe_key, win);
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
        if let Some(win) = running_map.remove(&key) {
            items.push(TaskbarItem {
                id: format!("running:{}", win.norm_exe),
                label: win.title,
                target: win.exe_path.clone(),
                icon_data_url: extract_icon_data_url(&win.exe_path),
                running: true,
                minimized: win.minimized,
                pinned: false,
                hwnd: Some(win.hwnd),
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

/// Minimizes a window into its dock icon with 60 FPS macOS Genie warp (or instant native minimize fallback).
fn animate_minimize(raw_hwnd: isize, icon_x: i32, icon_y: i32) {
    let Some(_anim_guard) = AnimatingGuard::try_acquire(raw_hwnd) else {
        return;
    };

    thread::spawn(move || unsafe {
        let _anim_guard = _anim_guard;
        let handle = raw_hwnd as HWND;
        if IsWindow(handle) == 0 {
            return;
        }

        let mut wp: WINDOWPLACEMENT = zeroed();
        wp.length = size_of::<WINDOWPLACEMENT>() as u32;
        let has_wp = GetWindowPlacement(handle, &mut wp) != 0;

        let mut start_rect: RECT = zeroed();
        let has_rect = GetWindowRect(handle, &mut start_rect) != 0;
        let was_maximized = IsZoomed(handle) != 0;

        if has_rect {
            let store = SAVED_WINDOWS.get_or_init(|| Mutex::new(HashMap::new()));
            if let Ok(mut guard) = store.lock() {
                guard.retain(|&h, _| IsWindow(h as HWND) != 0);
                guard.insert(
                    raw_hwnd,
                    SavedWindowState {
                        rect: if was_maximized {
                            start_rect
                        } else if has_wp {
                            wp.rcNormalPosition
                        } else {
                            start_rect
                        },
                        was_maximized,
                    },
                );
            }
        }

        // Native 60 FPS macOS Genie funnel warp (never resizes the target app window across processes)
        if crate::genie::is_genie_enabled() {
            if let Some(snap) = crate::genie::capture_window(raw_hwnd) {
                let snap_anim = snap.clone();
                crate::genie::store_snapshot(raw_hwnd, snap);
                crate::shell::peek_dock(900);
                crate::genie::play_genie_with_hooks(
                    &snap_anim,
                    icon_x,
                    icon_y,
                    false,
                    || unsafe {
                        // Minimize immediately after Frame 0 is on-screen (never leaves window stuck SW_HIDE)
                        ShowWindow(handle, SW_SHOWMINNOACTIVE);
                    },
                    || {},
                );
                return;
            }
        }

        // Instant, zero-lag fallback when Genie is disabled or window is DRM-protected
        ShowWindow(handle, SW_MINIMIZE);
    });
}

/// Restores a minimized window out of its dock icon with reverse Genie warp (or instant restore fallback).
fn animate_restore(raw_hwnd: isize, icon_x: i32, icon_y: i32) {
    let Some(_anim_guard) = AnimatingGuard::try_acquire(raw_hwnd) else {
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

        let (target_rect, should_maximize) = match saved {
            Some(state) => (state.rect, state.was_maximized),
            None if has_wp => (wp.rcNormalPosition, (wp.flags & 0x0002) != 0),
            None => {
                force_foreground_window(handle);
                return;
            }
        };

        if crate::genie::is_genie_enabled() {
            if let Some(mut snap) = crate::genie::take_snapshot(raw_hwnd) {
                snap.rect = target_rect;
                let ok = crate::genie::play_genie_with_hooks(
                    &snap,
                    icon_x,
                    icon_y,
                    true,
                    || {},
                    || unsafe {
                        if should_maximize {
                            ShowWindow(handle, SW_MAXIMIZE);
                        } else {
                            ShowWindow(handle, SW_RESTORE);
                        }
                        force_foreground_window(handle);
                    },
                );
                if ok {
                    return;
                }
            }
        }

        // Instant, 100%-reliable restore without slow cross-process SetWindowPos resizing
        if should_maximize {
            ShowWindow(handle, SW_MAXIMIZE);
        } else {
            ShowWindow(handle, SW_RESTORE);
        }
        force_foreground_window(handle);
    });
}

/// Reliably brings any window to the foreground, bypassing Windows 10/11 Foreground Lock.
unsafe fn force_foreground_window(handle: HWND) {
    if IsWindow(handle) == 0 {
        return;
    }
    if IsIconic(handle) != 0 {
        ShowWindow(handle, SW_RESTORE);
    } else if IsWindowVisible(handle) == 0 {
        ShowWindow(handle, SW_SHOW);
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
                let (default_x, default_y) = crate::shell::dock_center_point();
                let ix = icon_x.unwrap_or(default_x);
                let iy = icon_y.unwrap_or(default_y);

                if IsIconic(handle) != 0 {
                    animate_restore(raw_hwnd, ix, iy);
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
            | "afterfx"
            | "adobe premiere pro"
            | "photoshop"
            | "obs64"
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
            if IsZoomed(handle) != 0 {
                restore_merged_titlebar(raw_hwnd);
                ShowWindow(handle, SW_RESTORE);
            } else {
                ShowWindow(handle, SW_MAXIMIZE);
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

fn restore_merged_titlebar(raw_hwnd: isize) {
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
/// - Non-tabbed Win32 maximized windows: strip WS_CAPTION while maximized (restored on un-maximize/exit).
/// - Tabbed custom-titlebar maximized windows (Chrome/Edge/Explorer/VS Code/etc.): auto-hide Top Bar with top-edge peek.
/// Returns (has_active_window, is_maximized).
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
) -> (bool, bool) {
    // Clean up any previously merged windows that are no longer maximized or valid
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
    }

    let Some(target) = resolve_active_target_hwnd() else {
        crate::shell::set_topbar_tabbed_hide(false);
        return (false, false);
    };
    let handle = target as HWND;

    unsafe {
        // Ignore Desktop ("Program Manager" / WorkerW)
        let title_len = GetWindowTextLengthW(handle);
        if title_len <= 0 {
            crate::shell::set_topbar_tabbed_hide(false);
            return (false, false);
        }

        let maximized = IsZoomed(handle) != 0 && IsIconic(handle) == 0;
        let is_fg_target = fg_hwnd == target;

        if maximized && !is_fs && is_fg_target {
            let stem = exe_stem_for_hwnd(handle).unwrap_or_default();
            if is_tabbed_custom_titlebar_app(&stem) {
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

        (true, maximized)
    }
}
