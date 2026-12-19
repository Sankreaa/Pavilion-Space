use std::collections::{HashMap, HashSet};
use std::ffi::OsStr;
use std::mem::size_of;
use std::os::windows::ffi::{OsStrExt, OsStringExt};
use std::path::Path;
use std::ptr::{null, null_mut};
use std::sync::{Mutex, OnceLock};
use std::time::Duration;

use serde::Serialize;
use sysinfo::{ProcessRefreshKind, ProcessesToUpdate, System, UpdateKind};
use windows_sys::core::BOOL;
use windows_sys::Win32::Foundation::{ERROR_SUCCESS, HWND, LPARAM, RECT};
use windows_sys::Win32::System::Registry::{
    RegCloseKey, RegEnumKeyExW, RegOpenKeyExW, RegQueryValueExW, HKEY, HKEY_CURRENT_USER, KEY_READ,
    REG_SZ,
};
use windows_sys::Win32::System::Threading::{
    AttachThreadInput, GetCurrentThreadId, OpenProcess, TerminateProcess, WaitForSingleObject,
    PROCESS_SYNCHRONIZE, PROCESS_TERMINATE,
};
use windows_sys::Win32::UI::Input::KeyboardAndMouse::{
    keybd_event, SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYEVENTF_EXTENDEDKEY,
    KEYEVENTF_KEYUP, VK_B, VK_LWIN, VK_MENU, VK_RETURN,
};
use windows_sys::Win32::UI::Shell::ShellExecuteW;
use windows_sys::Win32::UI::WindowsAndMessaging::{
    AllowSetForegroundWindow, BringWindowToTop, EnumWindows, FindWindowW, GetClassNameW,
    GetForegroundWindow, GetWindow, GetWindowLongW, GetWindowPlacement, GetWindowRect,
    GetWindowTextLengthW, GetWindowTextW, GetWindowThreadProcessId, IsIconic, IsWindow,
    IsWindowVisible, PostMessageW, SetForegroundWindow, ShowWindow, ASFW_ANY, GWL_EXSTYLE,
    GW_OWNER, SW_RESTORE, SW_SHOW, SW_SHOWNORMAL, WINDOWPLACEMENT, WM_CLOSE, WS_EX_APPWINDOW,
    WS_EX_TOOLWINDOW,
};

const NOTIFY_ICON_SETTINGS: &str = "Control Panel\\NotifyIconSettings";

static ICON_CACHE: OnceLock<Mutex<HashMap<String, Option<String>>>> = OnceLock::new();
static SYS_POOL: OnceLock<Mutex<Option<System>>> = OnceLock::new();

fn with_system<R>(f: impl FnOnce(&mut System) -> R) -> Option<R> {
    let pool = SYS_POOL.get_or_init(|| Mutex::new(System::new().ok()));
    let mut guard = pool.lock().ok()?;
    if guard.is_none() {
        *guard = System::new().ok();
    }
    guard.as_mut().map(f)
}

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

fn cached_icon_for_path(exe_path: &str) -> Option<String> {
    let key = exe_path.to_ascii_lowercase();
    let cache = ICON_CACHE.get_or_init(|| Mutex::new(HashMap::new()));
    if let Ok(guard) = cache.lock() {
        if let Some(hit) = guard.get(&key) {
            return hit.clone();
        }
    }
    let extracted = crate::taskbar::extract_icon_for_path(exe_path);
    if let Ok(mut guard) = cache.lock() {
        if guard.len() >= 128 {
            guard.clear();
        }
        guard.insert(key, extracted.clone());
    }
    extracted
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

/// Resolves Windows KnownFolder GUID prefixes used in NotifyIconSettings\ExecutablePath.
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
        "{6D809377-6AF0-444B-8957-A3773F02200E}" => std::env::var("ProgramFiles")
            .ok()
            .or_else(|| Some("C:\\Program Files".into())),
        "{7C5A40EF-A0FB-4BFC-874A-C0F2E0B9FA8E}" | "{905E63B6-C1BF-494E-B29C-65B732D3D21A}" => {
            std::env::var("ProgramFiles(x86)")
                .ok()
                .or_else(|| Some("C:\\Program Files (x86)".into()))
        }
        "{F38BF404-1D43-42F2-9305-67DE0B28FC23}" => std::env::var("SystemRoot")
            .ok()
            .or_else(|| Some("C:\\Windows".into())),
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
    // 1. Snapshot running processes (prefer lowest PID per exe, typically main parent process)
    let mut running_by_path: HashMap<String, (u32, String)> = HashMap::new();
    let mut running_by_name: HashMap<String, (u32, String)> = HashMap::new();
    let _ = with_system(|sys| {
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
                    .and_modify(|e| {
                        if pid_u32 < e.0 {
                            e.0 = pid_u32;
                        }
                    })
                    .or_insert_with(|| (pid_u32, exe_str.clone()));
                if let Some(fname) = exe.file_name().and_then(|f| f.to_str()) {
                    running_by_name
                        .entry(fname.to_ascii_lowercase())
                        .and_modify(|e| {
                            if pid_u32 < e.0 {
                                e.0 = pid_u32;
                            }
                        })
                        .or_insert_with(|| (pid_u32, exe_str));
                }
            }
        }
    });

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
            if !seen_paths.insert(dedup_key) {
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

            let icon = cached_icon_for_path(live_exe);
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

/// Collects ALL running PIDs belonging to the same executable using a reusable sysinfo::System.
fn collect_matching_pids_with(sys: &mut System, seed_pid: u32, exe_path: &str) -> HashSet<u32> {
    let mut pids = HashSet::new();
    let self_pid = std::process::id();
    if seed_pid != 0 && seed_pid != self_pid {
        pids.insert(seed_pid);
    }

    let target_lower = exe_path.trim().to_ascii_lowercase();
    let target_fname = Path::new(exe_path.trim())
        .file_name()
        .and_then(|f| f.to_str())
        .map(|s| s.to_ascii_lowercase())
        .unwrap_or_default();

    if target_lower.is_empty() && target_fname.is_empty() {
        return pids;
    }

    sys.refresh_processes_specifics(
        ProcessesToUpdate::All,
        true,
        ProcessRefreshKind::nothing().with_exe(UpdateKind::OnlyIfNotSet),
    );
    for (pid, proc_) in sys.processes() {
        let p = pid.as_u32();
        if p == 0 || p == self_pid {
            continue;
        }
        if let Some(exe) = proc_.exe() {
            let s = exe.to_string_lossy().to_ascii_lowercase();
            if !target_lower.is_empty() && s == target_lower {
                pids.insert(p);
                continue;
            }
            if !target_fname.is_empty() {
                if let Some(fname) = exe.file_name().and_then(|f| f.to_str()) {
                    if fname.to_ascii_lowercase() == target_fname {
                        pids.insert(p);
                    }
                }
            }
        }
    }
    pids
}

fn collect_matching_pids(seed_pid: u32, exe_path: &str) -> HashSet<u32> {
    with_system(|sys| collect_matching_pids_with(sys, seed_pid, exe_path)).unwrap_or_else(|| {
        let mut pids = HashSet::new();
        if seed_pid != 0 {
            pids.insert(seed_pid);
        }
        pids
    })
}

fn is_ignored_helper_window(class_name: &str, title: &str) -> bool {
    let cls = class_name.to_ascii_lowercase();
    if matches!(
        cls.as_str(),
        "ime"
            | "msctfime ui"
            | "gdi+ hook window class"
            | "olemainthreadwndclass"
            | "cicmarshalwndclass"
            | "tooltips_class32"
            | "combolbox"
            | "shell_traywnd"
            | "notifyiconoverflowwindow"
            | "workerw"
            | "progman"
            | "edgeuiinputtopwndclass"
            | "applicationframeinputsinkwindow"
            | "static"
            | "ms_webcheckmonitor"
            | "ddemlevent"
            | "ddemlunicodeclient"
            | "ddemlunicodeserver"
    ) {
        return true;
    }
    let t = title.trim().to_ascii_lowercase();
    t == "default ime"
        || t == "msctfime ui"
        || t == "olemainthreadwndname"
        || t.starts_with("gdi+ window")
        || t == "hidden window"
        || t == "broadcasteventwindow"
}

struct FindAppWinCtx {
    pids: HashSet<u32>,
    visible_hwnd: HWND,
    visible_area: i64,
    iconic_hwnd: HWND,
    iconic_area: i64,
    hidden_hwnd: HWND,
    hidden_area: i64,
}

unsafe extern "system" fn find_app_window_cb(hwnd: HWND, lparam: LPARAM) -> BOOL {
    let ctx = &mut *(lparam as *mut FindAppWinCtx);
    let mut win_pid: u32 = 0;
    GetWindowThreadProcessId(hwnd, &mut win_pid);
    if !ctx.pids.contains(&win_pid) {
        return 1;
    }

    // Must have a non-empty window title
    let title_len = GetWindowTextLengthW(hwnd);
    if title_len <= 0 {
        return 1;
    }

    // Skip owned popup windows & toolwindows (unless explicitly marked WS_EX_APPWINDOW)
    let ex_style = GetWindowLongW(hwnd, GWL_EXSTYLE) as u32;
    let is_tool = (ex_style & WS_EX_TOOLWINDOW) != 0 && (ex_style & WS_EX_APPWINDOW) == 0;
    if is_tool {
        return 1;
    }
    if !GetWindow(hwnd, GW_OWNER).is_null() && (ex_style & WS_EX_APPWINDOW) == 0 {
        return 1;
    }

    let mut cls_buf = [0u16; 128];
    let cls_len = GetClassNameW(hwnd, cls_buf.as_mut_ptr(), cls_buf.len() as i32);
    let class_name = if cls_len > 0 {
        String::from_utf16_lossy(&cls_buf[..cls_len as usize])
    } else {
        String::new()
    };

    let mut title_buf = vec![0u16; (title_len as usize) + 1];
    let got = GetWindowTextW(hwnd, title_buf.as_mut_ptr(), title_buf.len() as i32);
    let title = if got > 0 {
        String::from_utf16_lossy(&title_buf[..got as usize])
    } else {
        String::new()
    };

    if is_ignored_helper_window(&class_name, &title) {
        return 1;
    }

    let mut wp: WINDOWPLACEMENT = std::mem::zeroed();
    wp.length = size_of::<WINDOWPLACEMENT>() as u32;
    let has_wp = GetWindowPlacement(hwnd, &mut wp) != 0;
    let norm_w = if has_wp {
        (wp.rcNormalPosition.right - wp.rcNormalPosition.left).max(0) as i64
    } else {
        0
    };
    let norm_h = if has_wp {
        (wp.rcNormalPosition.bottom - wp.rcNormalPosition.top).max(0) as i64
    } else {
        0
    };

    let mut rect: RECT = std::mem::zeroed();
    let has_rect = GetWindowRect(hwnd, &mut rect) != 0;
    let cur_w = if has_rect {
        (rect.right - rect.left).max(0) as i64
    } else {
        0
    };
    let cur_h = if has_rect {
        (rect.bottom - rect.top).max(0) as i64
    } else {
        0
    };

    if IsIconic(hwnd) != 0 {
        let area = (norm_w * norm_h).max(1);
        if area > ctx.iconic_area {
            ctx.iconic_hwnd = hwnd;
            ctx.iconic_area = area;
        }
        return 1;
    }

    if IsWindowVisible(hwnd) != 0 {
        if cur_w >= 120 && cur_h >= 80 {
            let area = cur_w * cur_h;
            if area > ctx.visible_area {
                ctx.visible_hwnd = hwnd;
                ctx.visible_area = area;
            }
        }
        return 1;
    }

    // Hidden-to-tray real main window candidate (must have plausible non-trivial normal dimensions)
    if norm_w >= 200 && norm_h >= 120 {
        let area = norm_w * norm_h;
        if area > ctx.hidden_area {
            ctx.hidden_hwnd = hwnd;
            ctx.hidden_area = area;
        }
    }

    1
}

/// Reliably restores and forces a target window to the foreground, bypassing Windows foreground lock.
unsafe fn force_foreground_window(target: HWND) {
    if target.is_null() || IsWindow(target) == 0 {
        return;
    }
    AllowSetForegroundWindow(ASFW_ANY);

    if IsIconic(target) != 0 {
        ShowWindow(target, SW_RESTORE);
    } else if IsWindowVisible(target) == 0 {
        ShowWindow(target, SW_RESTORE);
        ShowWindow(target, SW_SHOW);
    } else {
        ShowWindow(target, SW_SHOW);
    }

    let fg = GetForegroundWindow();
    let cur_tid = GetCurrentThreadId();
    let fg_tid = if !fg.is_null() {
        GetWindowThreadProcessId(fg, null_mut())
    } else {
        0
    };
    let target_tid = GetWindowThreadProcessId(target, null_mut());

    let attached_fg = fg_tid != 0 && fg_tid != cur_tid && AttachThreadInput(cur_tid, fg_tid, 1) != 0;
    let attached_target =
        target_tid != 0 && target_tid != cur_tid && AttachThreadInput(cur_tid, target_tid, 1) != 0;

    BringWindowToTop(target);
    let ok = SetForegroundWindow(target);

    if ok == 0 && GetForegroundWindow() != target {
        // Classic Windows foreground-lock bypass: brief Alt key tap allows SetForegroundWindow
        keybd_event(VK_MENU as u8, 0, KEYEVENTF_EXTENDEDKEY, 0);
        keybd_event(VK_MENU as u8, 0, KEYEVENTF_EXTENDEDKEY | KEYEVENTF_KEYUP, 0);
        BringWindowToTop(target);
        SetForegroundWindow(target);
    }

    if attached_target {
        AttachThreadInput(cur_tid, target_tid, 0);
    }
    if attached_fg {
        AttachThreadInput(cur_tid, fg_tid, 0);
    }
}

unsafe fn find_best_windows(pids: HashSet<u32>) -> (HWND, HWND, HWND) {
    let mut ctx = FindAppWinCtx {
        pids,
        visible_hwnd: null_mut(),
        visible_area: -1,
        iconic_hwnd: null_mut(),
        iconic_area: -1,
        hidden_hwnd: null_mut(),
        hidden_area: -1,
    };
    EnumWindows(Some(find_app_window_cb), &mut ctx as *mut FindAppWinCtx as LPARAM);
    (ctx.visible_hwnd, ctx.iconic_hwnd, ctx.hidden_hwnd)
}

unsafe fn shell_launch_exe(exe_path: &str) -> bool {
    let trimmed = exe_path.trim();
    if trimmed.is_empty() {
        return false;
    }
    let verb = wide("open");
    let file = wide(trimmed);
    let dir_w = Path::new(trimmed)
        .parent()
        .and_then(|p| p.to_str())
        .map(wide);
    let dir_ptr = dir_w.as_ref().map(|v| v.as_ptr()).unwrap_or(null());
    let res = ShellExecuteW(
        null_mut(),
        verb.as_ptr(),
        file.as_ptr(),
        null(),
        dir_ptr,
        SW_SHOWNORMAL,
    );
    (res as isize) > 32
}

/// Restores/focuses a tray app's real window across all its PIDs, or re-invokes its executable
/// (single-instance raise) with fallback to unhiding its hidden main window.
pub fn activate_tray_item(pid: u32, exe_path: &str) -> Result<(), String> {
    let pids = collect_matching_pids(pid, exe_path);

    unsafe {
        let (visible_hwnd, iconic_hwnd, hidden_hwnd) = find_best_windows(pids.clone());

        // 1. If a real visible or minimized top-level window exists, bring it forward immediately.
        let direct_target = if !visible_hwnd.is_null() {
            visible_hwnd
        } else {
            iconic_hwnd
        };
        if !direct_target.is_null() && IsWindow(direct_target) != 0 {
            force_foreground_window(direct_target);
            return Ok(());
        }

        // 2. App is hidden-to-tray (e.g. Discord, Claude, Google Drive, Creative Cloud, Steam).
        // Prefer single-instance ShellExecuteW so the app properly rebuilds & shows its UI.
        let launched = shell_launch_exe(exe_path);
        if launched {
            for _ in 0..7 {
                std::thread::sleep(Duration::from_millis(55));
                let fresh_pids = collect_matching_pids(pid, exe_path);
                let (v_hwnd, i_hwnd, _) = find_best_windows(fresh_pids);
                let found = if !v_hwnd.is_null() { v_hwnd } else { i_hwnd };
                if !found.is_null() && IsWindow(found) != 0 {
                    force_foreground_window(found);
                    return Ok(());
                }
            }
        }

        // 3. Fallback: if single-instance launch didn't reveal a window, unhide the real hidden window.
        if !hidden_hwnd.is_null() && IsWindow(hidden_hwnd) != 0 {
            force_foreground_window(hidden_hwnd);
            return Ok(());
        }

        if launched {
            return Ok(());
        }
    }
    Err("Tidak dapat membuka aplikasi tray tersebut".into())
}

struct ClosePidsCtx {
    pids: HashSet<u32>,
    closed_any: bool,
}

unsafe extern "system" fn close_pids_window_cb(hwnd: HWND, lparam: LPARAM) -> BOOL {
    let ctx = &mut *(lparam as *mut ClosePidsCtx);
    let mut win_pid: u32 = 0;
    GetWindowThreadProcessId(hwnd, &mut win_pid);
    if ctx.pids.contains(&win_pid) {
        PostMessageW(hwnd, WM_CLOSE, 0, 0);
        ctx.closed_any = true;
    }
    1
}

/// Gracefully closes or terminates a background tray app (including multi-process Electron/Chromium siblings).
pub fn quit_tray_item(pid: u32) -> Result<(), String> {
    if pid == 0 || pid == std::process::id() {
        return Err("PID tidak valid".into());
    }

    // Single pooled refresh: resolve exe path for this PID and collect sibling processes
    let pids = with_system(|sys| {
        sys.refresh_processes_specifics(
            ProcessesToUpdate::All,
            true,
            ProcessRefreshKind::nothing().with_exe(UpdateKind::OnlyIfNotSet),
        );
        let self_pid = std::process::id();
        let mut matched = HashSet::new();
        matched.insert(pid);

        let exe_path = sys
            .process(sysinfo::Pid::from_u32(pid))
            .and_then(|p| p.exe())
            .map(|e| e.to_string_lossy().to_string())
            .unwrap_or_default();

        let target_lower = exe_path.trim().to_ascii_lowercase();
        let target_fname = Path::new(exe_path.trim())
            .file_name()
            .and_then(|f| f.to_str())
            .map(|s| s.to_ascii_lowercase())
            .unwrap_or_default();

        if !target_lower.is_empty() || !target_fname.is_empty() {
            for (proc_pid, proc_) in sys.processes() {
                let p = proc_pid.as_u32();
                if p == 0 || p == self_pid {
                    continue;
                }
                if let Some(exe) = proc_.exe() {
                    let s = exe.to_string_lossy().to_ascii_lowercase();
                    if !target_lower.is_empty() && s == target_lower {
                        matched.insert(p);
                        continue;
                    }
                    if !target_fname.is_empty() {
                        if let Some(fname) = exe.file_name().and_then(|f| f.to_str()) {
                            if fname.to_ascii_lowercase() == target_fname {
                                matched.insert(p);
                            }
                        }
                    }
                }
            }
        }
        matched
    })
    .unwrap_or_else(|| {
        let mut set = HashSet::new();
        set.insert(pid);
        set
    });

    unsafe {
        let mut ctx = ClosePidsCtx {
            pids: pids.clone(),
            closed_any: false,
        };
        EnumWindows(
            Some(close_pids_window_cb),
            &mut ctx as *mut ClosePidsCtx as LPARAM,
        );

        let mut terminated_any = false;
        for target_pid in pids {
            let handle = OpenProcess(PROCESS_SYNCHRONIZE | PROCESS_TERMINATE, 0, target_pid);
            if !handle.is_null() {
                let exited_gracefully = if ctx.closed_any {
                    WaitForSingleObject(handle, 900) == 0
                } else {
                    false
                };
                if !exited_gracefully {
                    TerminateProcess(handle, 0);
                }
                windows_sys::Win32::Foundation::CloseHandle(handle);
                terminated_any = true;
            }
        }
        if terminated_any {
            return Ok(());
        }
    }
    Err("Tidak dapat menutup aplikasi tray (mungkin butuh hak Administrator)".into())
}

/// Opens Windows native tray overflow directly (without revealing the hidden taskbar),
/// falling back to Win+B + Enter only if Explorer has not created the overflow host yet.
pub fn open_native_tray() {
    unsafe {
        for cls in [
            "TopLevelWindowForOverflowXamlIsland",
            "NotifyIconOverflowWindow",
        ] {
            let wide_cls: Vec<u16> = OsStr::new(cls).encode_wide().chain(Some(0)).collect();
            let overflow = FindWindowW(wide_cls.as_ptr(), null());
            if !overflow.is_null() && IsWindow(overflow) != 0 {
                force_foreground_window(overflow);
                return;
            }
        }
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

        std::thread::sleep(Duration::from_millis(80));
        let seq2 = [make_key(VK_RETURN, false), make_key(VK_RETURN, true)];
        SendInput(seq2.len() as u32, seq2.as_ptr(), size_of::<INPUT>() as i32);
    }
}
