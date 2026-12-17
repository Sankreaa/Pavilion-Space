use std::ffi::OsStr;
use std::mem::zeroed;
use std::os::windows::ffi::OsStrExt;
use std::os::windows::process::CommandExt;
use std::process::{Command, Stdio};
use std::sync::{Mutex, OnceLock};

use serde::Serialize;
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

#[derive(Clone, Default)]
struct CachedWifi {
    ssid: Option<String>,
    signal: Option<u8>,
}

static WIFI_CACHE: OnceLock<Mutex<CachedWifi>> = OnceLock::new();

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

fn default_audio_endpoint() -> Option<IAudioEndpointVolume> {
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let enumerator: IMMDeviceEnumerator =
            CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).ok()?;
        let device = enumerator.GetDefaultAudioEndpoint(eRender, eConsole).ok()?;
        device.Activate::<IAudioEndpointVolume>(CLSCTX_ALL, None).ok()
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

/// Refreshes Wi-Fi SSID and signal strength (call periodically, e.g. every 10s).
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
            let wide_val = wide("ed);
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
