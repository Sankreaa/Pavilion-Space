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
    OpenProcess, QueryFullProcessImageNameW, PROCESS_QUERY_LIMITED_INFORMATION,
};
use windows_sys::Win32::UI::Shell::{
    SHGetFileInfoW, ShellExecuteW, SHFILEINFOW, SHGFI_ICON, SHGFI_LARGEICON,
};
use windows_sys::Win32::UI::WindowsAndMessaging::{
    DestroyIcon, EnumChildWindows, EnumWindows, GetForegroundWindow, GetIconInfo, GetWindow,
    GetWindowLongW, GetWindowPlacement, GetWindowRect, GetWindowTextLengthW, GetWindowTextW,
    GetWindowThreadProcessId, IsIconic, IsWindow, IsWindowVisible, IsZoomed, SetForegroundWindow,
    SetLayeredWindowAttributes, SetWindowLongW, SetWindowPlacement, SetWindowPos, ShowWindow,
    GWL_EXSTYLE, GW_OWNER, ICONINFO, LWA_ALPHA, SWP_NOACTIVATE, SWP_NOZORDER, SW_HIDE, SW_MAXIMIZE,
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

/// Smoothly shrinks, slides, and fades a window into its dock icon (macOS Scale + Fade effect).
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
        if GetWindowRect(handle, &mut start_rect) == 0 {
            ShowWindow(handle, SW_MINIMIZE);
            return;
        }

        let was_maximized = IsZoomed(handle) != 0;
        let store = SAVED_WINDOWS.get_or_init(|| Mutex::new(HashMap::new()));
        if let Ok(mut guard) = store.lock() {
            // Prune closed windows to avoid unbounded map growth over long uptime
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

        let start_x = start_rect.left as f64;
        let start_y = start_rect.top as f64;
        let start_w = (start_rect.right - start_rect.left).max(1) as f64;
        let start_h = (start_rect.bottom - start_rect.top).max(1) as f64;

        // Try native macOS Genie funnel warp first; fallback to Scale+Fade if window is DRM/blank.
        if let Some(snap) = if crate::genie::is_genie_enabled() { crate::genie::capture_window(raw_hwnd) } else { None } {
            let snap_anim = snap.clone();
            crate::genie::store_snapshot(raw_hwnd, snap);
            crate::shell::peek_dock(900);
            let mut wp_copy = wp;
            crate::genie::play_genie_with_hooks(
                &snap_anim,
                icon_x,
                icon_y,
                false,
                || unsafe {
                    // Hide real window AFTER Frame 0 is on-screen so zero DWM animation or flicker occurs
                    ShowWindow(handle, SW_HIDE);
                },
                || unsafe {
                    ShowWindow(handle, SW_SHOWMINNOACTIVE);
                    if has_wp {
                        wp_copy.showCmd = SW_SHOWMINNOACTIVE as u32;
                        SetWindowPlacement(handle, &wp_copy);
                    }
                },
            );
            return;
        }

        if was_maximized {
            ShowWindow(handle, SW_SHOWNORMAL);
            SetWindowPos(
                handle,
                std::ptr::null_mut(),
                start_rect.left,
                start_rect.top,
                start_w as i32,
                start_h as i32,
                SWP_NOZORDER | SWP_NOACTIVATE,
            );
        }

        let fade_guard = LayeredFadeGuard::begin(handle, 255);

        let end_w = 110.0;
        let end_h = 72.0;
        let end_x = icon_x as f64 - end_w / 2.0;
        let end_y = icon_y as f64 - end_h;

        for step in 1..=ANIM_FRAMES {
            if IsWindow(handle) == 0 {
                return;
            }
            let t = step as f64 / ANIM_FRAMES as f64;
            let eased = t * t * t; // ease-in cubic: accelerates cleanly into dock
            let alpha = ((1.0 - t * t) * 255.0).clamp(0.0, 255.0).round() as u8;
            let x = lerp(start_x, end_x, eased);
            let y = lerp(start_y, end_y, eased);
            let w = lerp(start_w, end_w, eased).max(64);
            let h = lerp(start_h, end_h, eased).max(48);

            fade_guard.set_alpha(alpha);
            SetWindowPos(
                handle,
                std::ptr::null_mut(),
                x,
                y,
                w,
                h,
                SWP_NOZORDER | SWP_NOACTIVATE,
            );
            thread::sleep(ANIM_FRAME_SLEEP);
        }

        ShowWindow(handle, SW_MINIMIZE);
        drop(fade_guard);

        // Restore saved normal position so Windows/Alt+Tab never remembers the tiny shrunk size.
        if has_wp {
            wp.showCmd = SW_SHOWMINNOACTIVE as u32;
            SetWindowPlacement(handle, &wp);
        }
    });
}

/// Smoothly expands, lifts, and fades in a minimized window out of its dock icon.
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
                ShowWindow(handle, SW_RESTORE);
                SetForegroundWindow(handle);
                return;
            }
        };

        if let Some(mut snap) = if crate::genie::is_genie_enabled() { crate::genie::take_snapshot(raw_hwnd) } else { None } {
            snap.rect = target_rect;
            let ok = crate::genie::play_genie_with_hooks(
                &snap,
                icon_x,
                icon_y,
                true,
                || {},
                || unsafe {
                    // Show real window BEFORE overlay drops so zero flicker occurs on restore
                    if should_maximize {
                        ShowWindow(handle, SW_MAXIMIZE);
                    } else {
                        ShowWindow(handle, SW_RESTORE);
                    }
                    SetForegroundWindow(handle);
                },
            );
            if ok {
                return;
            }
        }

        let end_x = target_rect.left as f64;
        let end_y = target_rect.top as f64;
        let end_w = (target_rect.right - target_rect.left).max(200) as f64;
        let end_h = (target_rect.bottom - target_rect.top).max(140) as f64;

        let start_w = 110.0;
        let start_h = 72.0;
        let start_x = icon_x as f64 - start_w / 2.0;
        let start_y = icon_y as f64 - start_h;

        let fade_guard = LayeredFadeGuard::begin(handle, 0);

        ShowWindow(handle, SW_SHOWNOACTIVATE);
        SetWindowPos(
            handle,
            std::ptr::null_mut(),
            start_x as i32,
            start_y as i32,
            start_w as i32,
            start_h as i32,
            SWP_NOZORDER | SWP_NOACTIVATE,
        );

        for step in 1..=ANIM_FRAMES {
            if IsWindow(handle) == 0 {
                return;
            }
            let t = step as f64 / ANIM_FRAMES as f64;
            let eased = 1.0 - (1.0 - t).powi(3); // ease-out cubic: brisk pop-out & gentle settle
            let fade_in = 1.0 - (1.0 - t) * (1.0 - t); // ease-out quad: crisp fade-in
            let alpha = (fade_in * 255.0).clamp(0.0, 255.0).round() as u8;
            let x = lerp(start_x, end_x, eased);
            let y = lerp(start_y, end_y, eased);
            let w = lerp(start_w, end_w, eased).max(64);
            let h = lerp(start_h, end_h, eased).max(48);

            SetWindowPos(
                handle,
                std::ptr::null_mut(),
                x,
                y,
                w,
                h,
                SWP_NOZORDER | SWP_NOACTIVATE,
            );
            fade_guard.set_alpha(alpha);
            thread::sleep(ANIM_FRAME_SLEEP);
        }

        drop(fade_guard);

        if should_maximize {
            ShowWindow(handle, SW_MAXIMIZE);
        }
        SetForegroundWindow(handle);
    });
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
            if IsWindow(handle) != 0 {
                let ix = icon_x.unwrap_or(960);
                let iy = icon_y.unwrap_or(1040);

                if IsIconic(handle) != 0 {
                    animate_restore(raw_hwnd, ix, iy);
                    return Ok("restored");
                }

                if GetForegroundWindow() == handle {
                    animate_minimize(raw_hwnd, ix, iy);
                    return Ok("minimized");
                }

                if SetForegroundWindow(handle) == 0 {
                    ShowWindow(handle, SW_SHOW);
                    SetForegroundWindow(handle);
                }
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
