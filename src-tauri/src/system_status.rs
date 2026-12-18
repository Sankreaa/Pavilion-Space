use std::cell::RefCell;
use std::collections::HashMap;
use std::ffi::OsStr;
use std::mem::zeroed;
use std::os::windows::ffi::OsStrExt;
use std::os::windows::process::CommandExt;
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, OnceLock};

use serde::Serialize;
use sysinfo::{
    MemoryRefreshKind, ProcessRefreshKind, ProcessesToUpdate, System, MINIMUM_CPU_UPDATE_INTERVAL,
};
use windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume;
use windows::Win32::Media::Audio::{eConsole, eRender, IMMDeviceEnumerator, MMDeviceEnumerator};
use windows::Win32::System::Com::{
    CoCreateInstance, CoInitializeEx, CLSCTX_ALL, COINIT_MULTITHREADED,
};
use windows_sys::Win32::Foundation::ERROR_SUCCESS;
use windows_sys::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};
use windows_sys::Win32::System::Registry::{
    RegCloseKey, RegDeleteValueW, RegOpenKeyExW, RegQueryValueExW, RegSetValueExW, HKEY,
    HKEY_CURRENT_USER, KEY_READ, KEY_WRITE, REG_SZ,
};
use windows_sys::Win32::System::Threading::CREATE_NO_WINDOW;

const RUN_KEY_PATH: &str = "Software\\Microsoft\\Windows\\CurrentVersion\\Run";
const RUN_VALUE_NAME: &str = "PavilionSpace";

#[derive(Serialize, Clone, PartialEq, Eq)]
pub struct SystemStatus {
    pub volume_percent: u8,
    pub muted: bool,
    pub battery_percent: Option<u8>,
    pub battery_charging: bool,
    pub wifi_ssid: Option<String>,
    pub wifi_signal: Option<u8>,
}

#[derive(Serialize, Clone)]
pub struct ProcessMemInfo {
    pub name: String,
    pub memory_bytes: u64,
}

#[derive(Serialize, Clone)]
pub struct SystemMonitorStats {
    pub cpu_percent: f32,
    pub mem_used_bytes: u64,
    pub mem_total_bytes: u64,
    pub top_processes: Vec<ProcessMemInfo>,
}

#[derive(Clone, Default)]
struct CachedWifi {
    ssid: Option<String>,
    signal: Option<u8>,
}

static WIFI_CACHE: OnceLock<Mutex<CachedWifi>> = OnceLock::new();
static WIFI_REFRESHING: AtomicBool = AtomicBool::new(false);
static SYS_MONITOR: OnceLock<Mutex<Option<System>>> = OnceLock::new();

thread_local! {
    static AUDIO_ENUMERATOR: RefCell<Option<IMMDeviceEnumerator>> = const { RefCell::new(None) };
}

#[inline]
fn wide(text: &str) -> Vec<u16> {
    OsStr::new(text).encode_wide().chain(std::iter::once(0)).collect()
}

fn read_battery() -> (Option<u8>, bool) {
    unsafe {
        let mut sps: SYSTEM_POWER_STATUS = zeroed();
        if GetSystemPowerStatus(&mut sps) == 0 {
            return (None, false);
        }
        let has_battery = (sps.BatteryFlag & 128) == 0 && sps.BatteryLifePercent <= 100;
        if !has_battery {
            return (None, false);
        }
        let charging = sps.ACLineStatus == 1 || (sps.BatteryFlag & 8) != 0;
        (Some(sps.BatteryLifePercent), charging)
    }
}

fn audio_enumerator() -> Option<IMMDeviceEnumerator> {
    if let Some(cached) = AUDIO_ENUMERATOR.with(|cell| cell.borrow().clone()) {
        return Some(cached);
    }
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let enumerator: IMMDeviceEnumerator =
            CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).ok()?;
        AUDIO_ENUMERATOR.with(|cell| {
            *cell.borrow_mut() = Some(enumerator.clone());
        });
        Some(enumerator)
    }
}

fn default_audio_endpoint() -> Option<IAudioEndpointVolume> {
    let enumerator = audio_enumerator()?;
    unsafe {
        match enumerator.GetDefaultAudioEndpoint(eRender, eConsole) {
            Ok(device) => device.Activate::<IAudioEndpointVolume>(CLSCTX_ALL, None).ok(),
            Err(_) => {
                // Reset cached enumerator in case the Windows Audio service restarted
                AUDIO_ENUMERATOR.with(|cell| {
                    *cell.borrow_mut() = None;
                });
                None
            }
        }
    }
}

fn read_volume() -> (u8, bool) {
    let Some(endpoint) = default_audio_endpoint() else {
        return (100, false);
    };
    unsafe {
        let scalar = endpoint
            .GetMasterVolumeLevelScalar()
            .unwrap_or(1.0)
            .clamp(0.0, 1.0);
        let muted = endpoint.GetMute().map(|b| b.as_bool()).unwrap_or(false);
        ((scalar * 100.0).round() as u8, muted)
    }
}

/// Refreshes Wi-Fi SSID and signal strength synchronously.
pub fn refresh_wifi() {
    let output = Command::new("netsh")
        .args(["wlan", "show", "interfaces"])
        .stdin(Stdio::null())
        .stderr(Stdio::null())
        .creation_flags(CREATE_NO_WINDOW)
        .output();

    let mut ssid: Option<String> = None;
    let mut signal: Option<u8> = None;

    if let Ok(out) = output {
        let text = String::from_utf8_lossy(&out.stdout);
        for line in text.lines() {
            let trimmed = line.trim();
            if let Some((key, val)) = trimmed.split_once(':') {
                let k = key.trim();
                let v = val.trim();
                if k.eq_ignore_ascii_case("SSID") && !v.is_empty() {
                    ssid = Some(v.to_string());
                } else if k.eq_ignore_ascii_case("Signal") {
                    if let Ok(pct) = v.trim_end_matches('%').trim().parse::<u8>() {
                        signal = Some(pct.min(100));
                    }
                }
            }
        }
    }

    let cache = WIFI_CACHE.get_or_init(|| Mutex::new(CachedWifi::default()));
    if let Ok(mut guard) = cache.lock() {
        guard.ssid = ssid;
        guard.signal = signal;
    }
}

/// Spawns a non-overlapping background thread for `netsh` so the 250ms monitor loop never stalls.
pub fn refresh_wifi_async() {
    if WIFI_REFRESHING.swap(true, Ordering::SeqCst) {
        return;
    }
    std::thread::spawn(|| {
        refresh_wifi();
        WIFI_REFRESHING.store(false, Ordering::SeqCst);
    });
}

fn cached_wifi() -> (Option<String>, Option<u8>) {
    let cache = WIFI_CACHE.get_or_init(|| Mutex::new(CachedWifi::default()));
    match cache.lock() {
        Ok(guard) => (guard.ssid.clone(), guard.signal),
        Err(_) => (None, None),
    }
}

pub fn read_system_status() -> SystemStatus {
    let (volume_percent, muted) = read_volume();
    let (battery_percent, battery_charging) = read_battery();
    let (wifi_ssid, wifi_signal) = cached_wifi();
    SystemStatus {
        volume_percent,
        muted,
        battery_percent,
        battery_charging,
        wifi_ssid,
        wifi_signal,
    }
}

pub fn toggle_mute() -> Result<SystemStatus, String> {
    let endpoint = default_audio_endpoint()
        .ok_or_else(|| "Default audio endpoint unavailable".to_string())?;
    unsafe {
        let muted = endpoint.GetMute().map(|b| b.as_bool()).unwrap_or(false);
        endpoint
            .SetMute(!muted, std::ptr::null())
            .map_err(|e| format!("Failed to toggle mute: {e}"))?;
    }
    Ok(read_system_status())
}

pub fn set_volume(percent: u8) -> Result<SystemStatus, String> {
    let endpoint = default_audio_endpoint()
        .ok_or_else(|| "Default audio endpoint unavailable".to_string())?;
    let clamped = (percent.min(100) as f32) / 100.0;
    unsafe {
        endpoint
            .SetMasterVolumeLevelScalar(clamped, std::ptr::null())
            .map_err(|e| format!("Failed to set volume: {e}"))?;
        if percent > 0 {
            let _ = endpoint.SetMute(false, std::ptr::null());
        }
    }
    Ok(read_system_status())
}

/* -------------------------------------------------------------------------- */
/* On-Demand System Monitor (CPU, RAM, Top 3 RAM apps)                        */
/* -------------------------------------------------------------------------- */

fn clean_process_name(raw: &str) -> String {
    let trimmed = raw.trim();
    if let Some(stripped) = trimmed
        .strip_suffix(".exe")
        .or_else(|| trimmed.strip_suffix(".EXE"))
    {
        stripped.to_string()
    } else {
        trimmed.to_string()
    }
}

pub fn read_system_monitor() -> SystemMonitorStats {
    let cell = SYS_MONITOR.get_or_init(|| Mutex::new(None));
    let mut guard = match cell.lock() {
        Ok(g) => g,
        Err(poisoned) => poisoned.into_inner(),
    };

    if guard.is_none() {
        if let Ok(mut sys) = System::new() {
            sys.refresh_cpu_usage();
            std::thread::sleep(MINIMUM_CPU_UPDATE_INTERVAL);
            *guard = Some(sys);
        }
    }

    let Some(sys) = guard.as_mut() else {
        return SystemMonitorStats {
            cpu_percent: 0.0,
            mem_used_bytes: 0,
            mem_total_bytes: 0,
            top_processes: Vec::new(),
        };
    };

    sys.refresh_cpu_usage();
    sys.refresh_memory_specifics(MemoryRefreshKind::nothing().with_ram());
    sys.refresh_processes_specifics(
        ProcessesToUpdate::All,
        true,
        ProcessRefreshKind::nothing().with_memory(),
    );

    let mut by_app: HashMap<String, u64> = HashMap::new();
    for proc_ in sys.processes().values() {
        let mem = proc_.memory();
        if mem == 0 {
            continue;
        }
        let raw_name = proc_.name().to_string_lossy();
        let name = clean_process_name(&raw_name);
        if name.is_empty() {
            continue;
        }
        *by_app.entry(name).or_insert(0) += mem;
    }

    let mut ranked: Vec<ProcessMemInfo> = by_app
        .into_iter()
        .map(|(name, memory_bytes)| ProcessMemInfo { name, memory_bytes })
        .collect();
    ranked.sort_unstable_by(|a, b| b.memory_bytes.cmp(&a.memory_bytes));
    ranked.truncate(3);

    SystemMonitorStats {
        cpu_percent: sys.global_cpu_usage().clamp(0.0, 100.0),
        mem_used_bytes: sys.used_memory(),
        mem_total_bytes: sys.total_memory(),
        top_processes: ranked,
    }
}

/* -------------------------------------------------------------------------- */
/* Windows Startup (HKCU\...\Run)                                             */
/* -------------------------------------------------------------------------- */

pub fn is_autostart_enabled() -> bool {
    let subkey = wide(RUN_KEY_PATH);
    let value = wide(RUN_VALUE_NAME);
    unsafe {
        let mut hkey: HKEY = std::ptr::null_mut();
        if RegOpenKeyExW(
            HKEY_CURRENT_USER,
            subkey.as_ptr(),
            0,
            KEY_READ,
            &mut hkey,
        ) != ERROR_SUCCESS
        {
            return false;
        }
        let mut data_len: u32 = 0;
        let exists = RegQueryValueExW(
            hkey,
            value.as_ptr(),
            std::ptr::null_mut(),
            std::ptr::null_mut(),
            std::ptr::null_mut(),
            &mut data_len,
        ) == ERROR_SUCCESS;
        RegCloseKey(hkey);
        exists
    }
}

pub fn set_autostart_enabled(enabled: bool) -> Result<bool, String> {
    let subkey = wide(RUN_KEY_PATH);
    let value = wide(RUN_VALUE_NAME);
    unsafe {
        let mut hkey: HKEY = std::ptr::null_mut();
        if RegOpenKeyExW(
            HKEY_CURRENT_USER,
            subkey.as_ptr(),
            0,
            KEY_WRITE,
            &mut hkey,
        ) != ERROR_SUCCESS
        {
            return Err("Could not open Windows Run registry key".to_string());
        }

        let res = if enabled {
            let exe = std::env::current_exe()
                .map_err(|e| format!("Could not resolve current exe: {e}"))?;
            let quoted = format!("\"{}\"", exe.to_string_lossy());
            let wide_val = wide(&quoted);
            let byte_len = (wide_val.len() * 2) as u32;
            RegSetValueExW(
                hkey,
                value.as_ptr(),
                0,
                REG_SZ,
                wide_val.as_ptr() as *const u8,
                byte_len,
            )
        } else {
            RegDeleteValueW(hkey, value.as_ptr())
        };

        RegCloseKey(hkey);

        if res == ERROR_SUCCESS || (!enabled && res == 2) {
            Ok(enabled)
        } else {
            Err(format!("Registry update failed with code {res}"))
        }
    }
}
