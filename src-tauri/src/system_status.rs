use std::cell::RefCell;
use std::collections::HashMap;
use std::ffi::{c_void, OsStr};
use std::mem::zeroed;
use std::os::windows::ffi::OsStrExt;
use std::os::windows::process::CommandExt;
use std::process::Command;
use std::sync::{Mutex, OnceLock};

use serde::Serialize;
use sysinfo::{
    MemoryRefreshKind, ProcessRefreshKind, ProcessesToUpdate, System, MINIMUM_CPU_UPDATE_INTERVAL,
};
use windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume;
use windows::core::{GUID, IUnknown, Interface};
use windows::Win32::Devices::FunctionDiscovery::PKEY_Device_FriendlyName;
use windows::Win32::Media::Audio::{
    eCapture, eConsole, eRender, AudioSessionStateExpired, IAudioSessionControl2,
    IAudioSessionManager2, IMMDeviceEnumerator, ISimpleAudioVolume, MMDeviceEnumerator,
    DEVICE_STATE_ACTIVE,
};
use windows::Win32::System::Com::{CoTaskMemFree, STGM_READ};
use windows::Win32::System::Com::{
    CoCreateInstance, CoInitializeEx, CLSCTX_ALL, COINIT_MULTITHREADED,
};
use windows_sys::Win32::Foundation::{CloseHandle, ERROR_SUCCESS};
use windows_sys::Win32::System::LibraryLoader::{GetProcAddress, LoadLibraryW};
use windows_sys::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};
use windows_sys::Win32::System::Registry::{
    RegCloseKey, RegDeleteValueW, RegOpenKeyExW, RegQueryValueExW, RegSetValueExW, HKEY,
    HKEY_CURRENT_USER, KEY_READ, KEY_WRITE, REG_SZ,
};
use windows_sys::Win32::System::Threading::{OpenProcess, QueryFullProcessImageNameW, CREATE_NO_WINDOW, PROCESS_QUERY_LIMITED_INFORMATION};

const RUN_KEY_PATH: &str = "Software\\Microsoft\\Windows\\CurrentVersion\\Run";
const RUN_VALUE_NAME: &str = "PavilionSpace";

#[derive(Serialize, Clone, PartialEq, Eq)]
pub struct SystemStatus {
    pub volume_percent: u8,
    pub muted: bool,
    pub mic_muted: bool,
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
pub struct DiskUsageInfo {
    pub mount: String,
    pub used_bytes: u64,
    pub total_bytes: u64,
}

#[derive(Serialize, Clone)]
pub struct SystemMonitorStats {
    pub cpu_percent: f32,
    pub mem_used_bytes: u64,
    pub mem_total_bytes: u64,
    pub top_processes: Vec<ProcessMemInfo>,
    pub disks: Vec<DiskUsageInfo>,
    pub battery_life_secs: Option<u32>,
}

#[derive(Clone, Default)]
struct CachedWifi {
    ssid: Option<String>,
    signal: Option<u8>,
}

static WIFI_CACHE: OnceLock<Mutex<CachedWifi>> = OnceLock::new();
static SYS_MONITOR: OnceLock<Mutex<Option<(System, std::time::Instant)>>> = OnceLock::new();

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

#[repr(C)]
#[derive(Clone, Copy)]
struct WlanGuid {
    data1: u32,
    data2: u16,
    data3: u16,
    data4: [u8; 8],
}

#[repr(C)]
struct WlanInterfaceInfo {
    interface_guid: WlanGuid,
    str_interface_description: [u16; 256],
    is_state: u32,
}

#[repr(C)]
struct WlanInterfaceInfoList {
    dw_number_of_items: u32,
    dw_index: u32,
    interface_info: [WlanInterfaceInfo; 1],
}

#[repr(C)]
struct Dot11Ssid {
    u_ssid_length: u32,
    uc_ssid: [u8; 32],
}

#[repr(C)]
struct WlanAssociationAttributes {
    dot11_ssid: Dot11Ssid,
    dot11_bss_type: u32,
    dot11_bssid: [u8; 6],
    dot11_phy_type: u32,
    u_dot11_phy_index: u32,
    wlan_signal_quality: u32,
    ul_rx_rate: u32,
    ul_tx_rate: u32,
}

#[repr(C)]
struct WlanConnectionAttributes {
    is_state: u32,
    wlan_connection_mode: u32,
    str_profile_name: [u16; 256],
    wlan_association_attributes: WlanAssociationAttributes,
}

type FnWlanOpenHandle = unsafe extern "system" fn(u32, *mut c_void, *mut u32, *mut *mut c_void) -> u32;
type FnWlanCloseHandle = unsafe extern "system" fn(*mut c_void, *mut c_void) -> u32;
type FnWlanEnumInterfaces = unsafe extern "system" fn(*mut c_void, *mut c_void, *mut *mut WlanInterfaceInfoList) -> u32;
type FnWlanQueryInterface = unsafe extern "system" fn(*mut c_void, *const WlanGuid, u32, *mut c_void, *mut u32, *mut *mut c_void, *mut u32) -> u32;
type FnWlanFreeMemory = unsafe extern "system" fn(*mut c_void);

struct WlanApi {
    open_handle: FnWlanOpenHandle,
    close_handle: FnWlanCloseHandle,
    enum_interfaces: FnWlanEnumInterfaces,
    query_interface: FnWlanQueryInterface,
    free_memory: FnWlanFreeMemory,
}

static WLAN_API: OnceLock<Option<WlanApi>> = OnceLock::new();

fn load_wlan_api() -> Option<&'static WlanApi> {
    WLAN_API
        .get_or_init(|| unsafe {
            let dll: Vec<u16> = OsStr::new("wlanapi.dll").encode_wide().chain(Some(0)).collect();
            let hmod = LoadLibraryW(dll.as_ptr());
            if hmod.is_null() {
                return None;
            }
            let p_open = GetProcAddress(hmod, b"WlanOpenHandle\0".as_ptr())?;
            let p_close = GetProcAddress(hmod, b"WlanCloseHandle\0".as_ptr())?;
            let p_enum = GetProcAddress(hmod, b"WlanEnumInterfaces\0".as_ptr())?;
            let p_query = GetProcAddress(hmod, b"WlanQueryInterface\0".as_ptr())?;
            let p_free = GetProcAddress(hmod, b"WlanFreeMemory\0".as_ptr())?;
            Some(WlanApi {
                open_handle: std::mem::transmute(p_open),
                close_handle: std::mem::transmute(p_close),
                enum_interfaces: std::mem::transmute(p_enum),
                query_interface: std::mem::transmute(p_query),
                free_memory: std::mem::transmute(p_free),
            })
        })
        .as_ref()
}

/// Refreshes Wi-Fi SSID and signal strength via native Win32 wlanapi.dll (0 child processes).
pub fn refresh_wifi() {
    let mut ssid: Option<String> = None;
    let mut signal: Option<u8> = None;

    if let Some(api) = load_wlan_api() {
        unsafe {
            let mut negotiated: u32 = 0;
            let mut handle: *mut c_void = std::ptr::null_mut();
            if (api.open_handle)(2, std::ptr::null_mut(), &mut negotiated, &mut handle) == 0 && !handle.is_null() {
                let mut list_ptr: *mut WlanInterfaceInfoList = std::ptr::null_mut();
                if (api.enum_interfaces)(handle, std::ptr::null_mut(), &mut list_ptr) == 0 && !list_ptr.is_null() {
                    let count = (*list_ptr).dw_number_of_items as usize;
                    let base = (*list_ptr).interface_info.as_ptr();
                    for i in 0..count {
                        let info = &*base.add(i);
                        // wlan_interface_state_connected == 1
                        if info.is_state != 1 {
                            continue;
                        }
                        let mut data_size: u32 = 0;
                        let mut data_ptr: *mut c_void = std::ptr::null_mut();
                        let mut opcode_type: u32 = 0;
                        // wlan_intf_opcode_current_connection == 7
                        if (api.query_interface)(
                            handle,
                            &info.interface_guid,
                            7,
                            std::ptr::null_mut(),
                            &mut data_size,
                            &mut data_ptr,
                            &mut opcode_type,
                        ) == 0
                            && !data_ptr.is_null()
                            && (data_size as usize) >= std::mem::size_of::<WlanConnectionAttributes>()
                        {
                            let conn = &*(data_ptr as *const WlanConnectionAttributes);
                            let attr = &conn.wlan_association_attributes;
                            let len = (attr.dot11_ssid.u_ssid_length as usize).min(32);
                            if len > 0 {
                                let name = String::from_utf8_lossy(&attr.dot11_ssid.uc_ssid[..len]).trim().to_string();
                                if !name.is_empty() {
                                    ssid = Some(name);
                                }
                            }
                            signal = Some((attr.wlan_signal_quality.min(100)) as u8);
                            (api.free_memory)(data_ptr);
                            break;
                        }
                        if !data_ptr.is_null() {
                            (api.free_memory)(data_ptr);
                        }
                    }
                    (api.free_memory)(list_ptr as *mut c_void);
                }
                let _ = (api.close_handle)(handle, std::ptr::null_mut());
            }
        }
    }

    let cache = WIFI_CACHE.get_or_init(|| Mutex::new(CachedWifi::default()));
    if let Ok(mut guard) = cache.lock() {
        guard.ssid = ssid;
        guard.signal = signal;
    }
}

/// Native wlanapi.dll query runs in microseconds with zero child processes or extra OS threads.
pub fn refresh_wifi_async() {
    refresh_wifi();
}

fn cached_wifi() -> (Option<String>, Option<u8>) {
    let cache = WIFI_CACHE.get_or_init(|| Mutex::new(CachedWifi::default()));
    match cache.lock() {
        Ok(guard) => (guard.ssid.clone(), guard.signal),
        Err(_) => (None, None),
    }
}

fn default_capture_endpoint() -> Option<IAudioEndpointVolume> {
    AUDIO_ENUMERATOR.with(|cell| unsafe {
        if cell.borrow().is_none() {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
            let created: IMMDeviceEnumerator =
                CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).ok()?;
            *cell.borrow_mut() = Some(created);
        }
        let borrow = cell.borrow();
        let enumerator = borrow.as_ref()?;
        let device = enumerator
            .GetDefaultAudioEndpoint(eCapture, eConsole)
            .ok()?;
        device.Activate::<IAudioEndpointVolume>(CLSCTX_ALL, None).ok()
    })
}

fn read_mic_muted() -> bool {
    let Some(endpoint) = default_capture_endpoint() else {
        return false;
    };
    unsafe { endpoint.GetMute().map(|b| b.as_bool()).unwrap_or(false) }
}

pub fn toggle_mic_mute() -> Result<SystemStatus, String> {
    let endpoint = default_capture_endpoint()
        .ok_or_else(|| "Default microphone unavailable".to_string())?;
    unsafe {
        let muted = endpoint.GetMute().map(|b| b.as_bool()).unwrap_or(false);
        endpoint
            .SetMute(!muted, std::ptr::null())
            .map_err(|e| format!("Failed to toggle mic mute: {e}"))?;
    }
    Ok(read_system_status())
}

/// Reads laptop display brightness (0..=100) via WMI; returns None on desktop monitors without WMI backlight.
pub fn get_brightness() -> Option<u8> {
    let output = Command::new("powershell")
        .args([
            "-NoProfile",
            "-NonInteractive",
            "-Command",
            "(Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightness -ErrorAction SilentlyContinue | Select-Object -First 1).CurrentBrightness",
        ])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .ok()?;
    if !output.status.success() {
        return None;
    }
    let text = String::from_utf8_lossy(&output.stdout).trim().to_string();
    text.parse::<u8>().ok().map(|v| v.min(100))
}

/// Sets laptop display brightness (0..=100) via WMI off-thread.
pub fn set_brightness(percent: u8) {
    let clamped = percent.min(100);
    std::thread::spawn(move || {
        let cmd = format!(
            "(Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightnessMethods -ErrorAction SilentlyContinue | Select-Object -First 1) | Invoke-CimMethod -MethodName WmiSetBrightness -Arguments @{{Timeout=1;Brightness={clamped}}} | Out-Null"
        );
        let _ = Command::new("powershell")
            .args(["-NoProfile", "-NonInteractive", "-Command", &cmd])
            .creation_flags(CREATE_NO_WINDOW)
            .output();
    });
}

pub fn read_system_status() -> SystemStatus {
    let (volume_percent, muted) = read_volume();
    let mic_muted = read_mic_muted();
    let (battery_percent, battery_charging) = read_battery();
    let (wifi_ssid, wifi_signal) = cached_wifi();
    SystemStatus {
        volume_percent,
        muted,
        mic_muted,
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


#[link(name = "kernel32")]
extern "system" {
    fn GetLogicalDrives() -> u32;
    fn GetDriveTypeW(lp_root_path_name: *const u16) -> u32;
    fn GetDiskFreeSpaceExW(
        lp_directory_name: *const u16,
        lp_free_bytes_available_to_caller: *mut u64,
        lp_total_number_of_bytes: *mut u64,
        lp_total_number_of_free_bytes: *mut u64,
    ) -> i32;
}

const DRIVE_FIXED_TYPE: u32 = 3;

fn read_fixed_disks() -> Vec<DiskUsageInfo> {
    let mut out = Vec::new();
    let mask = unsafe { GetLogicalDrives() };
    for idx in 0..26u8 {
        if (mask & (1u32 << idx)) == 0 {
            continue;
        }
        let letter = (b'A' + idx) as char;
        let root = format!("{letter}:\\");
        let wroot = wide(&root);
        let dtype = unsafe { GetDriveTypeW(wroot.as_ptr()) };
        if dtype != DRIVE_FIXED_TYPE {
            continue;
        }
        let mut avail: u64 = 0;
        let mut total: u64 = 0;
        let mut free: u64 = 0;
        let ok = unsafe {
            GetDiskFreeSpaceExW(wroot.as_ptr(), &mut avail, &mut total, &mut free)
        };
        if ok != 0 && total > 0 {
            out.push(DiskUsageInfo {
                mount: format!("{letter}:"),
                used_bytes: total.saturating_sub(free),
                total_bytes: total,
            });
        }
    }
    out
}

fn read_battery_life_secs() -> Option<u32> {
    unsafe {
        let mut sps: SYSTEM_POWER_STATUS = zeroed();
        if GetSystemPowerStatus(&mut sps) == 0 {
            return None;
        }
        if sps.ACLineStatus == 0 && sps.BatteryLifeTime != u32::MAX && sps.BatteryLifeTime > 0 {
            Some(sps.BatteryLifeTime)
        } else {
            None
        }
    }
}

/// Reads the current Windows DWM AccentColor (HKCU\Software\Microsoft\Windows\DWM\AccentColor)
/// and converts little-endian 0xAABBGGRR into a CSS #rrggbb hex string.
pub fn get_windows_accent_color() -> Option<String> {
    let subkey = wide("Software\\Microsoft\\Windows\\DWM");
    let value = wide("AccentColor");
    unsafe {
        let mut key: HKEY = std::ptr::null_mut();
        if RegOpenKeyExW(HKEY_CURRENT_USER, subkey.as_ptr(), 0, KEY_READ, &mut key) != ERROR_SUCCESS
        {
            return None;
        }
        let mut val: u32 = 0;
        let mut size: u32 = std::mem::size_of::<u32>() as u32;
        let mut kind: u32 = 0;
        let status = RegQueryValueExW(
            key,
            value.as_ptr(),
            std::ptr::null(),
            &mut kind,
            (&mut val as *mut u32).cast(),
            &mut size,
        );
        RegCloseKey(key);
        if status != ERROR_SUCCESS || size < 4 {
            return None;
        }
        let r = (val & 0xFF) as u8;
        let g = ((val >> 8) & 0xFF) as u8;
        let b = ((val >> 16) & 0xFF) as u8;
        Some(format!("#{r:02x}{g:02x}{b:02x}"))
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
            *guard = Some((sys, std::time::Instant::now()));
        }
    }

    let Some((sys, last_used)) = guard.as_mut() else {
        return SystemMonitorStats {
            cpu_percent: 0.0,
            mem_used_bytes: 0,
            mem_total_bytes: 0,
            top_processes: Vec::new(),
            disks: read_fixed_disks(),
            battery_life_secs: read_battery_life_secs(),
        };
    };

    *last_used = std::time::Instant::now();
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
        disks: read_fixed_disks(),
        battery_life_secs: read_battery_life_secs(),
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

/// Frees the cached sysinfo::System process table if the System Monitor popover has been idle for >= 15s.
pub fn drop_idle_system_monitor() {
    let Some(cell) = SYS_MONITOR.get() else {
        return;
    };
    if let Ok(mut guard) = cell.try_lock() {
        if let Some((_, last_used)) = guard.as_ref() {
            if last_used.elapsed() >= std::time::Duration::from_secs(15) {
                *guard = None;
            }
        }
    }
}

#[derive(Serialize, Clone)]
pub struct AudioOutputDevice {
    pub id: String,
    pub name: String,
    pub is_default: bool,
}

const CLSID_POLICY_CONFIG_CLIENT: GUID = GUID::from_u128(0x870af99c_171d_4f9e_af0d_e63df40c2bc9);
const IID_IPOLICY_CONFIG: GUID = GUID::from_u128(0xf8679f50_850a_41cf_9c72_430f290290c8);

/// Lists active Windows audio playback (render) devices on-demand.
pub fn list_audio_outputs() -> Vec<AudioOutputDevice> {
    let mut devices = Vec::new();
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let Ok(enumerator) =
            CoCreateInstance::<_, IMMDeviceEnumerator>(&MMDeviceEnumerator, None, CLSCTX_ALL)
        else {
            return devices;
        };

        let default_id = enumerator
            .GetDefaultAudioEndpoint(eRender, eConsole)
            .ok()
            .and_then(|dev| dev.GetId().ok())
            .map(|pwstr| {
                let s = pwstr.to_string().unwrap_or_default();
                CoTaskMemFree(Some(pwstr.0 as *const _));
                s
            })
            .unwrap_or_default();

        let Ok(collection) = enumerator.EnumAudioEndpoints(eRender, DEVICE_STATE_ACTIVE) else {
            return devices;
        };
        let count = collection.GetCount().unwrap_or(0);
        for i in 0..count {
            let Ok(dev) = collection.Item(i) else {
                continue;
            };
            let id = match dev.GetId() {
                Ok(pwstr) => {
                    let s = pwstr.to_string().unwrap_or_default();
                    CoTaskMemFree(Some(pwstr.0 as *const _));
                    s
                }
                Err(_) => continue,
            };
            let name = dev
                .OpenPropertyStore(STGM_READ)
                .ok()
                .and_then(|store| store.GetValue(&PKEY_Device_FriendlyName).ok())
                .map(|prop| prop.to_string())
                .filter(|s| !s.trim().is_empty())
                .unwrap_or_else(|| "Audio Output".to_string());

            devices.push(AudioOutputDevice {
                is_default: id == default_id,
                id,
                name,
            });
        }
    }
    devices
}

/// Switches the default Windows audio output device using COM IPolicyConfig::SetDefaultEndpoint (vtable slot 13).
pub fn set_default_audio_output(device_id: &str) -> Result<(), String> {
    if device_id.trim().is_empty() {
        return Err("Empty device id".to_string());
    }
    let wide_id = wide(device_id);
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let unk: IUnknown =
            CoCreateInstance(&CLSID_POLICY_CONFIG_CLIENT, None, CLSCTX_ALL)
                .map_err(|e| format!("PolicyConfig init failed: {e}"))?;
        let mut raw_ptr: *mut std::ffi::c_void = std::ptr::null_mut();
        let hr = unk.query(&IID_IPOLICY_CONFIG, &mut raw_ptr);
        if hr.is_err() || raw_ptr.is_null() {
            return Err("IPolicyConfig unavailable".to_string());
        }
        let vtable = *(raw_ptr as *const *const usize);
        let set_default: unsafe extern "system" fn(*mut std::ffi::c_void, *const u16, u32) -> i32 =
            std::mem::transmute(*vtable.add(13));
        let release: unsafe extern "system" fn(*mut std::ffi::c_void) -> u32 =
            std::mem::transmute(*vtable.add(2));

        // Apply for eConsole (0), eMultimedia (1), and eCommunications (2)
        let mut ok = false;
        for role in 0u32..=2u32 {
            if set_default(raw_ptr, wide_id.as_ptr(), role) >= 0 {
                ok = true;
            }
        }
        release(raw_ptr);
        if ok {
            Ok(())
        } else {
            Err("Failed to switch default audio output".to_string())
        }
    }
}


/* -------------------------------------------------------------------------- */
/* Per-App Volume Mixer (WASAPI IAudioSessionManager2)                        */
/* -------------------------------------------------------------------------- */

#[derive(Serialize, Clone)]
pub struct AppAudioSession {
    pub pid: u32,
    pub name: String,
    pub volume_percent: u8,
    pub muted: bool,
}

fn process_display_name(pid: u32) -> Option<String> {
    if pid == 0 {
        return None;
    }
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
        let full = String::from_utf16_lossy(&buf[..len as usize]);
        let file = std::path::Path::new(&full)
            .file_name()
            .and_then(|n| n.to_str())?;
        let cleaned = clean_process_name(file);
        if cleaned.is_empty() {
            return None;
        }
        let mut chars = cleaned.chars();
        let pretty = match chars.next() {
            Some(c) => c.to_uppercase().collect::<String>() + chars.as_str(),
            None => cleaned,
        };
        Some(pretty)
    }
}

fn default_session_manager() -> Option<IAudioSessionManager2> {
    let enumerator = audio_enumerator()?;
    unsafe {
        let device = enumerator.GetDefaultAudioEndpoint(eRender, eConsole).ok()?;
        device.Activate::<IAudioSessionManager2>(CLSCTX_ALL, None).ok()
    }
}

pub fn list_app_audio_sessions() -> Vec<AppAudioSession> {
    let Some(mgr) = default_session_manager() else {
        return Vec::new();
    };
    let mut sessions: Vec<AppAudioSession> = Vec::new();
    let mut seen_pids = std::collections::HashSet::<u32>::new();
    let own_pid = std::process::id();

    unsafe {
        let Ok(enumerator) = mgr.GetSessionEnumerator() else {
            return Vec::new();
        };
        let count = enumerator.GetCount().unwrap_or(0);
        for i in 0..count {
            let Ok(ctrl) = enumerator.GetSession(i) else {
                continue;
            };
            if let Ok(state) = ctrl.GetState() {
                if state == AudioSessionStateExpired {
                    continue;
                }
            }
            let Ok(ctrl2) = ctrl.cast::<IAudioSessionControl2>() else {
                continue;
            };
            let Ok(simple) = ctrl.cast::<ISimpleAudioVolume>() else {
                continue;
            };
            let is_sys = ctrl2.IsSystemSoundsSession().0 == 0;
            let pid = if is_sys {
                0
            } else {
                ctrl2.GetProcessId().unwrap_or(0)
            };
            if pid == own_pid || !seen_pids.insert(pid) {
                continue;
            }
            let name = if is_sys || pid == 0 {
                "System Sounds".to_string()
            } else {
                process_display_name(pid).unwrap_or_else(|| format!("App #{pid}"))
            };
            let vol = simple
                .GetMasterVolume()
                .map(|v| (v * 100.0).round().clamp(0.0, 100.0) as u8)
                .unwrap_or(100);
            let muted = simple.GetMute().map(|b| b.as_bool()).unwrap_or(false);
            sessions.push(AppAudioSession {
                pid,
                name,
                volume_percent: vol,
                muted,
            });
        }
    }

    sessions.sort_by(|a, b| {
        if a.pid == 0 {
            std::cmp::Ordering::Greater
        } else if b.pid == 0 {
            std::cmp::Ordering::Less
        } else {
            a.name.to_lowercase().cmp(&b.name.to_lowercase())
        }
    });
    sessions
}

pub fn set_app_audio_volume(target_pid: u32, percent: u8) -> Result<(), String> {
    let mgr = default_session_manager()
        .ok_or_else(|| "Audio session manager unavailable".to_string())?;
    let level = (percent.min(100) as f32) / 100.0;
    unsafe {
        let enumerator = mgr
            .GetSessionEnumerator()
            .map_err(|e| format!("Failed to enumerate audio sessions: {e}"))?;
        let count = enumerator.GetCount().unwrap_or(0);
        for i in 0..count {
            let Ok(ctrl) = enumerator.GetSession(i) else { continue };
            let Ok(ctrl2) = ctrl.cast::<IAudioSessionControl2>() else { continue };
            let is_sys = ctrl2.IsSystemSoundsSession().0 == 0;
            let pid = if is_sys { 0 } else { ctrl2.GetProcessId().unwrap_or(0) };
            if pid == target_pid {
                if let Ok(simple) = ctrl.cast::<ISimpleAudioVolume>() {
                    let _ = simple.SetMasterVolume(level, std::ptr::null());
                    if percent > 0 {
                        let _ = simple.SetMute(false, std::ptr::null());
                    }
                }
            }
        }
    }
    Ok(())
}

pub fn toggle_app_audio_mute(target_pid: u32) -> Result<bool, String> {
    let mgr = default_session_manager()
        .ok_or_else(|| "Audio session manager unavailable".to_string())?;
    let mut next_muted: Option<bool> = None;
    unsafe {
        let enumerator = mgr
            .GetSessionEnumerator()
            .map_err(|e| format!("Failed to enumerate audio sessions: {e}"))?;
        let count = enumerator.GetCount().unwrap_or(0);
        for i in 0..count {
            let Ok(ctrl) = enumerator.GetSession(i) else { continue };
            let Ok(ctrl2) = ctrl.cast::<IAudioSessionControl2>() else { continue };
            let is_sys = ctrl2.IsSystemSoundsSession().0 == 0;
            let pid = if is_sys { 0 } else { ctrl2.GetProcessId().unwrap_or(0) };
            if pid == target_pid {
                if let Ok(simple) = ctrl.cast::<ISimpleAudioVolume>() {
                    let target_state = match next_muted {
                        Some(m) => m,
                        None => {
                            let cur = simple.GetMute().map(|b| b.as_bool()).unwrap_or(false);
                            let flipped = !cur;
                            next_muted = Some(flipped);
                            flipped
                        }
                    };
                    let _ = simple.SetMute(target_state, std::ptr::null());
                }
            }
        }
    }
    Ok(next_muted.unwrap_or(false))
}
