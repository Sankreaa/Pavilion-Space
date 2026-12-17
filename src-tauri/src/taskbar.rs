use std::collections::hash_map::DefaultHasher;
use std::collections::{HashMap, HashSet};
use std::ffi::OsStr;
use std::hash::{Hash, Hasher};
use std::mem::{size_of, zeroed};
use std::os::windows::ffi::OsStrExt;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};

use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use image::codecs::png::PngEncoder;
use image::{ExtendedColorType, ImageEncoder};
use serde::Serialize;
use windows_sys::Win32::Foundation::{CloseHandle, HWND, LPARAM};
use windows_sys::Win32::Graphics::Gdi::{
    CreateCompatibleDC, DeleteDC, DeleteObject, GetDIBits, GetObjectW, BITMAP, BITMAPINFO,
    BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS, RGBQUAD,
};
use windows_sys::Win32::System::Threading::{
    OpenProcess, QueryFullProcessImageNameW, PROCESS_QUERY_LIMITED_INFORMATION,
};
use windows_sys::Win32::UI::Shell::{
    SHGetFileInfoW, ShellExecuteW, SHFILEINFOW, SHGFI_ICON, SHGFI_LARGEICON,
};
use windows_sys::Win32::UI::WindowsAndMessaging::{
    DestroyIcon, EnumWindows, GetIconInfo, GetWindow, GetWindowLongW, GetWindowTextLengthW,
    GetWindowTextW, GetWindowThreadProcessId, IsIconic, IsWindow, IsWindowVisible,
    SetForegroundWindow, ShowWindow, GWL_EXSTYLE, GW_OWNER, ICONINFO, SW_RESTORE, SW_SHOWNORMAL,
    WS_EX_APPWINDOW, WS_EX_TOOLWINDOW,
};

#[derive(Serialize, Clone)]
pub struct TaskbarItem {
    pub id: String,
    pub label: String,
    pub target: String,
    pub icon_data_url: Option<String>,
    pub running: bool,
    pub pinned: bool,
    pub hwnd: Option<isize>,
}

struct RunningWindow {
    hwnd: isize,
    title: String,
    exe_path: String,
    exe_stem: String,
    norm_exe: String,
    norm_title: String,
}

static ICON_CACHE: OnceLock<Mutex<HashMap<String, Option<String>>>> = OnceLock::new();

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

/// Lightweight fingerprint to skip redundant IPC serialization when nothing changed.
pub fn compute_fingerprint(items: &[TaskbarItem]) -> u64 {
    let mut hasher = DefaultHasher::new();
    items.len().hash(&mut hasher);
    for item in items {
        item.id.hash(&mut hasher);
        item.label.hash(&mut hasher);
        item.running.hash(&mut hasher);
        item.pinned.hash(&mut hasher);
        item.hwnd.hash(&mut hasher);
    }
    hasher.finish()
}

fn extract_icon_data_url(path: &str) -> Option<String> {
    let cache = ICON_CACHE.get_or_init(|| Mutex::new(HashMap::with_capacity(32)));
    if let Ok(guard) = cache.lock() {
        if let Some(cached) = guard.get(path) {
            return cached.clone();
        }
    }

    let extracted = extract_icon_uncached(path);

    if let Ok(mut guard) = cache.lock() {
        guard.insert(path.to_string(), extracted.clone());
    }
    extracted
}

fn extract_icon_uncached(path: &str) -> Option<String> {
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

        let png_url = if !icon_info.hbmColor.is_null() {
            let mut bm: BITMAP = zeroed();
            let got = GetObjectW(
                icon_info.hbmColor as _,
                size_of::<BITMAP>() as i32,
                &mut bm as *mut BITMAP as *mut core::ffi::c_void,
            );
            if got > 0 && bm.bmWidth > 0 && bm.bmHeight > 0 {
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
                let lines = if !hdc.is_null() {
                    let copied = GetDIBits(
                        hdc,
                        icon_info.hbmColor,
                        0,
                        h,
                        pixels.as_mut_ptr() as *mut core::ffi::c_void,
                        &mut bi,
                        DIB_RGB_COLORS,
                    );
                    DeleteDC(hdc);
                    copied
                } else {
                    0
                };

                if lines > 0 {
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
                } else {
                    None
                }
            } else {
                None
            }
        } else {
            None
        };

        if !icon_info.hbmColor.is_null() {
            DeleteObject(icon_info.hbmColor as _);
        }
        if !icon_info.hbmMask.is_null() {
            DeleteObject(icon_info.hbmMask as _);
        }
        DestroyIcon(shfi.hIcon);

        png_url
    }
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
            )
        {
            return 1;
        }

        let mut pid: u32 = 0;
        GetWindowThreadProcessId(hwnd, &mut pid);
        if pid == 0 || pid == std::process::id() {
            return 1;
        }

        let Some(exe_path) = process_exe_path(pid) else {
            return 1;
        };
        let exe_stem = Path::new(&exe_path)
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("App")
            .to_string();

        if exe_stem.eq_ignore_ascii_case("textinputhost")
            || exe_stem.eq_ignore_ascii_case("applicationframehost")
            || exe_stem.eq_ignore_ascii_case("shellexperiencehost")
        {
            return 1;
        }

        let norm_exe = normalize_key(&exe_stem);
        let norm_title = normalize_key(&title);
        let list = &mut *(lparam as *mut Vec<RunningWindow>);
        list.push(RunningWindow {
            hwnd: hwnd as isize,
            title,
            exe_path,
            exe_stem,
            norm_exe,
            norm_title,
        });
        1
    }

    let mut list = Vec::with_capacity(16);
    unsafe {
        EnumWindows(Some(collect), &mut list as *mut Vec<RunningWindow> as LPARAM);
    }
    list
}

/// Menggabungkan aplikasi pinned di Taskbar Windows + aplikasi yang sedang berjalan.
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
                || (!w.norm_title.is_empty() && w.norm_title.contains(&norm_label))
        });

        let (running, hwnd) = match matched {
            Some(win) => {
                matched_exes.insert(win.exe_path.to_ascii_lowercase());
                (true, Some(win.hwnd))
            }
            None => (false, None),
        };

        items.push(TaskbarItem {
            id: format!("pinned:{norm_label}"),
            label: label.to_string(),
            target: target.clone(),
            icon_data_url: extract_icon_data_url(&target),
            running,
            pinned: true,
            hwnd,
        });
    }

    // 2. Running apps not already covered by pinned items
    let mut seen_running: HashSet<String> = HashSet::with_capacity(windows.len());
    for win in windows {
        let exe_key = win.exe_path.to_ascii_lowercase();
        if matched_exes.contains(&exe_key) || !seen_running.insert(exe_key) {
            continue;
        }
        items.push(TaskbarItem {
            id: format!("running:{}", win.norm_exe),
            label: win.title,
            target: win.exe_path.clone(),
            icon_data_url: extract_icon_data_url(&win.exe_path),
            running: true,
            pinned: false,
            hwnd: Some(win.hwnd),
        });
    }

    items
}

/// Fokuskan jendela jika aplikasi sedang berjalan, atau buka shortcut/exe-nya.
pub fn activate_item(target: &str, hwnd: Option<isize>) -> Result<(), String> {
    if let Some(raw_hwnd) = hwnd {
        let handle = raw_hwnd as HWND;
        unsafe {
            if IsWindow(handle) != 0 {
                if IsIconic(handle) != 0 {
                    ShowWindow(handle, SW_RESTORE);
                }
                SetForegroundWindow(handle);
                return Ok(());
            }
        }
    }

    let file = wide(target);
    let verb = wide("open");
    let result = unsafe {
        ShellExecuteW(
            std::ptr::null_mut(),
            verb.as_ptr(),
            file.as_ptr(),
            std::ptr::null(),
            std::ptr::null(),
            SW_SHOWNORMAL,
        )
    };

    if result as isize > 32 {
        Ok(())
    } else {
        Err(format!("Could not launch '{target}'"))
    }
}
