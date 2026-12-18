use std::collections::{HashMap, HashSet};
use std::ffi::OsStr;
use std::mem::size_of;
use std::os::windows::ffi::{OsStrExt, OsStringExt};
use std::path::Path;
use std::ptr::{null, null_mut};

use serde::Serialize;
use sysinfo::{ProcessRefreshKind, ProcessesToUpdate, System, UpdateKind};
use windows_sys::core::BOOL;
use windows_sys::Win32::Foundation::{ERROR_SUCCESS, HWND, LPARAM};
use windows_sys::Win32::System::Registry::{
    RegCloseKey, RegEnumKeyExW, RegOpenKeyExW, RegQueryValueExW, HKEY, HKEY_CURRENT_USER, KEY_READ,
    REG_SZ,
};
use windows_sys::Win32::System::Threading::{OpenProcess, TerminateProcess, PROCESS_TERMINATE};
use windows_sys::Win32::UI::Input::KeyboardAndMouse::{
    SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYEVENTF_KEYUP, VK_B, VK_LWIN,
    VK_RETURN,
};
use windows_sys::Win32::UI::Shell::ShellExecuteW;
use windows_sys::Win32::UI::WindowsAndMessaging::{
    EnumWindows, GetWindowTextLengthW, GetWindowThreadProcessId, IsIconic, IsWindow,
    IsWindowVisible, PostMessageW, SetForegroundWindow, ShowWindow, SW_RESTORE, SW_SHOW,
    SW_SHOWNORMAL, WM_CLOSE,
};

const NOTIFY_ICON_SETTINGS: &str = "Control Panel\\NotifyIconSettings";

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TrayItem {
    pub id: String,
    pub label: String,
    pub exe_path: String,
    pub pid: u32,
    pub icon: Option<String>,
}

fn wide(s: &str) -> Vec<u16> {
    OsStr::new(s)
        .encode_wide()
        .chain(std::iter::once(0))
        .collect()
}

fn read_reg_sz(hkey: HKEY, value_name: &str) -> Option<String> {
    unsafe {
        let name_w = wide(value_name);
        let mut value_type: u32 = 0;
        let mut data_len: u32 = 0;
        let status = RegQueryValueExW(
            hkey,
            name_w.as_ptr(),
            null_mut(),
            &mut value_type,
            null_mut(),
            &mut data_len,
        );
        if status != ERROR_SUCCESS || value_type != REG_SZ || data_len < 2 {
            return None;
        }
        let mut buf = vec![0u16; (data_len as usize) / 2];
        let status = RegQueryValueExW(
            hkey,
            name_w.as_ptr(),
            null_mut(),
            &mut value_type,
            buf.as_mut_ptr() as *mut u8,
            &mut data_len,
        );
        if status != ERROR_SUCCESS {
            return None;
        }
        while buf.last() == Some(&0) {
            buf.pop();
        }
        let text = std::ffi::OsString::from_wide(&buf)
            .to_string_lossy()
            .trim()
            .to_string();
        if text.is_empty() {
            None
        } else {
            Some(text)
        }
    }
}

/// Resolves Windows KnownFolder GUID prefixes used in `NotifyIconSettings\ExecutablePath`.
fn expand_known_folder_path(raw: &str) -> String {
    let trimmed = raw.trim();
    if !trimmed.starts_with('{') {
        return trimmed.to_string();
    }
    let Some(end) = trimmed.find('}') else {
        return trimmed.to_string();
    };
    let guid = trimmed[..=end].to_ascii_uppercase();
    let rest = &trimmed[end + 1..];

    let prefix: Option<String> = match guid.as_str() {
        "{6D809377-6AF0-444B-8957-A3773F02200E}" => {
            std::env::var("ProgramFiles").ok().or_else(|| Some("C:\\Program Files".into()))
        }
        "{7C5A40EF-A0FB-4BFC-874A-C0F2E0B9FA8E}" | "{905E63B6-C1BF-494E-B29C-65B732D3D21A}" => {
            std::env::var("ProgramFiles(x86)")
                .ok()
                .or_else(|| Some("C:\\Program Files (x86)".into()))
        }
        "{F38BF404-1D43-42F2-9305-67DE0B28FC23}" => {
            std::env::var("SystemRoot").ok().or_else(|| Some("C:\\Windows".into()))
        }
        "{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}" => Some("C:\\Windows\\System32".into()),
        "{F1B32785-6FBA-4FCF-9D55-7B8E7F157091}" => std::env::var("LOCALAPPDATA").ok(),
        "{3EB685DB-65F9-4CF6-A03A-E3EF65729F3D}" => std::env::var("APPDATA").ok(),
        _ => None,
    };

    match prefix {
        Some(base) => format!("{base}{rest}"),
        None => trimmed.to_string(),
    }
}

/// Lists currently running apps that have registered Windows System Tray icons.
/// Runs strictly on-demand when the user opens the Pavilion System Tray popover.
pub fn list_tray_items() -> Vec<TrayItem> {
    // 1. Snapshot running processes (path lowercase -> (pid, real_path))
    let mut running_by_path: HashMap<String, (u32, String)> = HashMap::new();
    let mut running_by_name: HashMap<String, (u32, String)> = HashMap::new();
    if let Ok(mut sys) = System::new() {
        sys.refresh_processes_specifics(
            ProcessesToUpdate::All,
            true,
            ProcessRefreshKind::nothing().with_exe(UpdateKind::OnlyIfNotSet),
        );
        let self_pid = std::process::id();
        for (pid, proc_) in sys.processes() {
            let pid_u32 = pid.as_u32();
            if pid_u32 == 0 || pid_u32 == self_pid {
                continue;
            }
            if let Some(exe) = proc_.exe() {
                let exe_str = exe.to_string_lossy().to_string();
                let lower_path = exe_str.to_ascii_lowercase();
                running_by_path
                    .entry(lower_path)
                    .or_insert_with(|| (pid_u32, exe_str.clone()));
                if let Some(fname) = exe.file_name().and_then(|f| f.to_str()) {
                    running_by_name
                        .entry(fname.to_ascii_lowercase())
                        .or_insert_with(|| (pid_u32, exe_str));
                }
            }
        }
    }

    if running_by_path.is_empty() {
        return Vec::new();
    }

    // 2. Read HKCU\Control Panel\NotifyIconSettings and intersect with running processes
    let mut items: Vec<TrayItem> = Vec::new();
    let mut seen_paths: HashSet<String> = HashSet::new();

    unsafe {
        let root_path_w = wide(NOTIFY_ICON_SETTINGS);
        let mut root_key: HKEY = null_mut();
        if RegOpenKeyExW(
            HKEY_CURRENT_USER,
            root_path_w.as_ptr(),
            0,
            KEY_READ,
            &mut root_key,
        ) != ERROR_SUCCESS
        {
            return items;
        }

        let mut index: u32 = 0;
        let mut name_buf = [0u16; 256];
        loop {
            let mut name_len = name_buf.len() as u32;
            let status = RegEnumKeyExW(
                root_key,
                index,
                name_buf.as_mut_ptr(),
                &mut name_len,
                null_mut(),
                null_mut(),
                null_mut(),
                null_mut(),
            );
            if status != ERROR_SUCCESS {
                break;
            }
            index += 1;

            let mut subkey: HKEY = null_mut();
            if RegOpenKeyExW(root_key, name_buf.as_ptr(), 0, KEY_READ, &mut subkey)
                != ERROR_SUCCESS
            {
                continue;
            }

            let raw_exe = read_reg_sz(subkey, "ExecutablePath");
            let tooltip = read_reg_sz(subkey, "InitialTooltip");
            RegCloseKey(subkey);

            let Some(raw_exe) = raw_exe else {
                continue;
            };
            let resolved = expand_known_folder_path(&raw_exe);
            let lower_resolved = resolved.to_ascii_lowercase();

            // Skip Explorer and OS shell hosts
            let fname_lower = Path::new(&resolved)
                .file_name()
                .and_then(|f| f.to_str())
                .map(|s| s.to_ascii_lowercase())
                .unwrap_or_default();
            if matches!(
                fname_lower.as_str(),
                "" | "explorer.exe"
                    | "shellexperiencehost.exe"
                    | "startmenuexperiencehost.exe"
                    | "searchhost.exe"
                    | "textinputhost.exe"
                    | "pavilion-space.exe"
            ) {
                continue;
            }

            let matched = running_by_path
                .get(&lower_resolved)
                .or_else(|| running_by_name.get(&fname_lower));

            let Some(&(pid, ref live_exe)) = matched else {
                continue;
            };

            let dedup_key = live_exe.to_ascii_lowercase();
            if !seen_paths.insert(dedup_key.clone()) {
                continue;
            }

            let fallback_name = Path::new(live_exe)
                .file_stem()
                .and_then(|s| s.to_str())
                .unwrap_or("App")
                .to_string();
            let label = tooltip
                .filter(|t| !t.trim().is_empty())
                .unwrap_or(fallback_name);

            let icon = crate::taskbar::extract_icon_for_path(live_exe);
            items.push(TrayItem {
                id: format!("tray-{pid}"),
                label,
                exe_path: live_exe.clone(),
                pid,
                icon,
            });
        }

        RegCloseKey(root_key);
    }

    items.sort_by(|a, b| a.label.to_lowercase().cmp(&b.label.to_lowercase()));
    items
}

struct FindPidCtx {
    pid: u32,
    visible_hwnd: HWND,
    any_titled_hwnd: HWND,
}

unsafe extern "system" fn find_pid_window_cb(hwnd: HWND, lparam: LPARAM) -> BOOL {
    let ctx = &mut *(lparam as *mut FindPidCtx);
    let mut win_pid: u32 = 0;
    GetWindowThreadProcessId(hwnd, &mut win_pid);
    if win_pid != ctx.pid {
        return 1;
    }
    let title_len = GetWindowTextLengthW(hwnd);
    if title_len <= 0 {
        return 1;
    }
    if IsWindowVisible(hwnd) != 0 {
        ctx.visible_hwnd = hwnd;
        return 0;
    }
    if ctx.any_titled_hwnd.is_null() {
        ctx.any_titled_hwnd = hwnd;
    }
    1
}

/// Restores/focuses a tray app's window, or re-invokes its executable (single-instance raise).
pub fn activate_tray_item(pid: u32, exe_path: &str) -> Result<(), String> {
    unsafe {
        let mut ctx = FindPidCtx {
            pid,
            visible_hwnd: null_mut(),
            any_titled_hwnd: null_mut(),
        };
        EnumWindows(Some(find_pid_window_cb), &mut ctx as *mut FindPidCtx as LPARAM);

        let target = if !ctx.visible_hwnd.is_null() {
            ctx.visible_hwnd
        } else {
            ctx.any_titled_hwnd
        };

        if !target.is_null() && IsWindow(target) != 0 {
            if IsIconic(target) != 0 {
                ShowWindow(target, SW_RESTORE);
            } else {
                ShowWindow(target, SW_SHOW);
            }
            SetForegroundWindow(target);
            return Ok(());
        }

        if !exe_path.trim().is_empty() {
            let verb = wide("open");
            let file = wide(exe_path);
            let res = ShellExecuteW(
                null_mut(),
                verb.as_ptr(),
                file.as_ptr(),
                null(),
                null(),
                SW_SHOWNORMAL,
            );
            if (res as isize) > 32 {
                return Ok(());
            }
        }
    }
    Err("Tidak dapat membuka aplikasi tray tersebut".into())
}

struct ClosePidCtx {
    pid: u32,
    closed_any: bool,
}

unsafe extern "system" fn close_pid_window_cb(hwnd: HWND, lparam: LPARAM) -> BOOL {
    let ctx = &mut *(lparam as *mut ClosePidCtx);
    let mut win_pid: u32 = 0;
    GetWindowThreadProcessId(hwnd, &mut win_pid);
    if win_pid == ctx.pid {
        PostMessageW(hwnd, WM_CLOSE, 0, 0);
        ctx.closed_any = true;
    }
    1
}

/// Gracefully closes or terminates a background tray app by PID.
pub fn quit_tray_item(pid: u32) -> Result<(), String> {
    if pid == 0 || pid == std::process::id() {
        return Err("PID tidak valid".into());
    }
    unsafe {
        let mut ctx = ClosePidCtx {
            pid,
            closed_any: false,
        };
        EnumWindows(
            Some(close_pid_window_cb),
            &mut ctx as *mut ClosePidCtx as LPARAM,
        );

        let handle = OpenProcess(PROCESS_TERMINATE, 0, pid);
        if !handle.is_null() {
            TerminateProcess(handle, 0);
            windows_sys::Win32::Foundation::CloseHandle(handle);
            return Ok(());
        }
    }
    Err("Tidak dapat menutup aplikasi tray (mungkin butuh hak Administrator)".into())
}

/// Triggers Windows native tray overflow via Win+B then Enter (useful for USB Safely Remove).
pub fn open_native_tray() {
    unsafe {
        let make_key = |vk: u16, up: bool| INPUT {
            r#type: INPUT_KEYBOARD,
            Anonymous: INPUT_0 {
                ki: KEYBDINPUT {
                    wVk: vk,
                    wScan: 0,
                    dwFlags: if up { KEYEVENTF_KEYUP } else { 0 },
                    time: 0,
                    dwExtraInfo: 0,
                },
            },
        };

        let seq1 = [
            make_key(VK_LWIN, false),
            make_key(VK_B, false),
            make_key(VK_B, true),
            make_key(VK_LWIN, true),
        ];
        SendInput(seq1.len() as u32, seq1.as_ptr(), size_of::<INPUT>() as i32);

        std::thread::sleep(std::time::Duration::from_millis(80));
        let seq2 = [make_key(VK_RETURN, false), make_key(VK_RETURN, true)];
        SendInput(seq2.len() as u32, seq2.as_ptr(), size_of::<INPUT>() as i32);
    }
}