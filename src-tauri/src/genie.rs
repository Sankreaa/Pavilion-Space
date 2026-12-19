use std::collections::HashMap;
use std::f64::consts::PI;
use std::ffi::OsStr;
use std::mem::{size_of, zeroed};
use std::os::windows::ffi::OsStrExt;
use std::ptr::{null, null_mut};
use std::sync::atomic::{AtomicBool, AtomicI32, AtomicIsize, AtomicU32, Ordering};
use std::sync::{Mutex, OnceLock};
use std::thread;
use std::time::{Duration, Instant};

use windows_sys::Win32::Foundation::{GetLastError, ERROR_CLASS_ALREADY_EXISTS, HWND, LPARAM, LRESULT, POINT, RECT, SIZE, WPARAM};
use windows_sys::Win32::Graphics::Gdi::{
    BitBlt, CreateCompatibleDC, CreateDIBSection, DeleteDC, DeleteObject, GetDC, GetDeviceCaps,
    ReleaseDC, SelectObject, AC_SRC_ALPHA, AC_SRC_OVER, BITMAPINFO, BITMAPINFOHEADER, BI_RGB,
    BLENDFUNCTION, DIB_RGB_COLORS, SRCCOPY, VREFRESH,
};
use windows_sys::Win32::Storage::Xps::PrintWindow;
use windows_sys::Win32::System::LibraryLoader::GetModuleHandleW;
use windows_sys::Win32::UI::Accessibility::{SetWinEventHook, HWINEVENTHOOK};
use windows_sys::Win32::UI::WindowsAndMessaging::{
    CreateWindowExW, DefWindowProcW, DestroyWindow, DispatchMessageW, GetForegroundWindow,
    GetMessageW, GetTopWindow, GetWindow, GetWindowLongW, GW_HWNDNEXT, GW_OWNER,
    GetWindowRect, GetWindowTextLengthW, GetWindowTextW, GetWindowThreadProcessId, IsWindow,
    IsWindowVisible, PeekMessageW, RegisterClassW, ShowWindow, SystemParametersInfoW,
    TranslateMessage, UpdateLayeredWindow, ANIMATIONINFO, EVENT_SYSTEM_FOREGROUND,
    EVENT_SYSTEM_MINIMIZESTART, GWL_EXSTYLE, MSG, PM_REMOVE, SPI_GETANIMATION, SPI_SETANIMATION,
    SW_SHOWNOACTIVATE, ULW_ALPHA, WINEVENT_OUTOFCONTEXT, WINEVENT_SKIPOWNPROCESS, WNDCLASSW,
    WS_EX_LAYERED, WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW, WS_EX_TOPMOST, WS_EX_TRANSPARENT, WS_POPUP,
};

const PW_RENDERFULLCONTENT: u32 = 0x0000_0002;
const _DEFAULT_GENIE_DURATION_MS: f64 = 410.0;
static ANIMATION_FPS: AtomicU32 = AtomicU32::new(0);

pub fn set_animation_fps(fps: u32) -> u32 {
    let val = if fps == 0 { 0 } else { fps.clamp(30, 240) };
    ANIMATION_FPS.store(val, Ordering::Relaxed);
    val
}

pub fn get_animation_fps() -> u32 {
    ANIMATION_FPS.load(Ordering::Relaxed)
}
#[link(name = "winmm")]
extern "system" {
    fn timeBeginPeriod(u_period: u32) -> u32;
    fn timeEndPeriod(u_period: u32) -> u32;
}

#[link(name = "dwmapi")]
extern "system" {
    fn DwmFlush() -> i32;
    fn DwmSetWindowAttribute(
        hwnd: HWND,
        dw_attribute: u32,
        pv_attribute: *const std::ffi::c_void,
        cb_attribute: u32,
    ) -> i32;
}

const DWMWA_TRANSITIONS_FORCEDISABLED: u32 = 3;

/// Per-window DWM transition suppression (instant 0ms effect on Windows 11, no global SPI lag).
pub struct DwmTransitionSuppressGuard {
    hwnd: HWND,
}

impl DwmTransitionSuppressGuard {
    pub fn acquire(raw_hwnd: isize) -> Self {
        let hwnd = raw_hwnd as HWND;
        unsafe {
            if !hwnd.is_null() && IsWindow(hwnd) != 0 {
                let val: i32 = 1;
                DwmSetWindowAttribute(
                    hwnd,
                    DWMWA_TRANSITIONS_FORCEDISABLED,
                    (&val as *const i32).cast(),
                    size_of::<i32>() as u32,
                );
            }
        }
        Self { hwnd }
    }
}

impl Drop for DwmTransitionSuppressGuard {
    fn drop(&mut self) {
        unsafe {
            if !self.hwnd.is_null() && IsWindow(self.hwnd) != 0 {
                let val: i32 = 0;
                DwmSetWindowAttribute(
                    self.hwnd,
                    DWMWA_TRANSITIONS_FORCEDISABLED,
                    (&val as *const i32).cast(),
                    size_of::<i32>() as u32,
                );
            }
        }
    }
}

struct HighResTimerGuard;

impl HighResTimerGuard {
    fn acquire() -> Self {
        unsafe {
            timeBeginPeriod(1);
        }
        Self
    }
}

impl Drop for HighResTimerGuard {
    fn drop(&mut self) {
        unsafe {
            timeEndPeriod(1);
        }
    }
}

/// Temporarily mutes Windows native minimize/restore animation ONLY while a Genie animation
/// is actively playing, eliminating double-animation flicker while keeping native '-' smooth.
struct NativeAnimSuppressGuard;
impl NativeAnimSuppressGuard {
    fn acquire() -> Self {
        sync_native_min_animation(true);
        Self
    }
}
impl Drop for NativeAnimSuppressGuard {
    fn drop(&mut self) {
        sync_native_min_animation(false);
    }
}

static SAVED_NATIVE_ANIM: AtomicI32 = AtomicI32::new(-1);
const DOCK_SLOT_HALF_W: f64 = 20.0; // 40px wide, matches Dock icon size
const MAX_SNAPSHOT_WIDTH: i32 = 640;
const MAX_CACHED_SNAPSHOTS: usize = 6;

#[derive(Clone)]
pub struct WindowSnapshot {
    pub width: i32,
    pub height: i32,
    pub rect: RECT,
    /// Top-down 32-bit BGRA pixels (premultiplied alpha = 255).
    pub pixels: Vec<u32>,
}

static SNAPSHOT_CACHE: OnceLock<Mutex<HashMap<isize, WindowSnapshot>>> = OnceLock::new();
static CLASS_REGISTERED: AtomicBool = AtomicBool::new(false);
static HOOK_STARTED: AtomicBool = AtomicBool::new(false);
static GENIE_ENABLED: AtomicBool = AtomicBool::new(true);
static GENIE_DURATION_MS_CFG: AtomicU32 = AtomicU32::new(300);
static LAST_ACTIVE_HWND: AtomicIsize = AtomicIsize::new(0);

pub fn last_active_hwnd() -> isize {
    LAST_ACTIVE_HWND.load(Ordering::Relaxed)
}

pub fn get_genie_duration_ms() -> u32 {
    GENIE_DURATION_MS_CFG.load(Ordering::Relaxed)
}

pub fn set_genie_duration_ms(ms: u32) -> u32 {
    let clamped = ms.clamp(180, 750);
    GENIE_DURATION_MS_CFG.store(clamped, Ordering::Relaxed);
    clamped
}

pub fn is_genie_enabled() -> bool {
    GENIE_ENABLED.load(Ordering::Relaxed)
}

/// Suppresses native Windows minimize animation (session-only, no registry write)
/// while Genie is active to prevent double-animation, and restores it cleanly when disabled/exiting.
pub fn sync_native_min_animation(suppress: bool) {
    unsafe {
        if suppress {
            if SAVED_NATIVE_ANIM.load(Ordering::SeqCst) == -1 {
                let mut info = ANIMATIONINFO {
                    cbSize: size_of::<ANIMATIONINFO>() as u32,
                    iMinAnimate: 0,
                };
                if SystemParametersInfoW(
                    SPI_GETANIMATION,
                    info.cbSize,
                    (&mut info as *mut ANIMATIONINFO).cast(),
                    0,
                ) != 0
                {
                    let orig = if info.iMinAnimate != 0 { 1 } else { 0 };
                    SAVED_NATIVE_ANIM.store(orig, Ordering::SeqCst);
                    if orig == 1 {
                        info.iMinAnimate = 0;
                        SystemParametersInfoW(
                            SPI_SETANIMATION,
                            info.cbSize,
                            (&mut info as *mut ANIMATIONINFO).cast(),
                            0,
                        );
                    }
                }
            }
        } else if SAVED_NATIVE_ANIM.swap(-1, Ordering::SeqCst) == 1 {
            let mut info = ANIMATIONINFO {
                cbSize: size_of::<ANIMATIONINFO>() as u32,
                iMinAnimate: 1,
            };
            SystemParametersInfoW(
                SPI_SETANIMATION,
                info.cbSize,
                (&mut info as *mut ANIMATIONINFO).cast(),
                0,
            );
        }
    }
}

pub fn set_genie_enabled(enabled: bool) {
    GENIE_ENABLED.store(enabled, Ordering::Relaxed);
}

pub fn shutdown() {
    sync_native_min_animation(false);
}

fn wide(s: &str) -> Vec<u16> {
    OsStr::new(s)
        .encode_wide()
        .chain(std::iter::once(0))
        .collect()
}

#[inline]
fn smoothstep(t: f64) -> f64 {
    let x = t.clamp(0.0, 1.0);
    x * x * (3.0 - 2.0 * x)
}

#[inline]
fn lerp_f64(a: f64, b: f64, t: f64) -> f64 {
    a + (b - a) * t
}

/// Premultiply a 0xFFRRGGBB (BGRA in little-endian memory) pixel by `alpha` (0..=255).
#[inline]
fn scale_pixel_alpha(px: u32, alpha: u32) -> u32 {
    if alpha == 0 {
        return 0;
    }
    if alpha >= 255 {
        return px | 0xFF00_0000;
    }
    let rb = (((px & 0x00FF_00FF) * alpha) >> 8) & 0x00FF_00FF;
    let g = (((px & 0x0000_FF00) * alpha) >> 8) & 0x0000_FF00;
    (alpha << 24) | rb | g
}

pub fn store_snapshot(hwnd: isize, snap: WindowSnapshot) {
    let cache = SNAPSHOT_CACHE.get_or_init(|| Mutex::new(HashMap::new()));
    if let Ok(mut guard) = cache.lock() {
        unsafe {
            guard.retain(|&h, _| IsWindow(h as HWND) != 0);
        }
        if guard.len() >= MAX_CACHED_SNAPSHOTS && !guard.contains_key(&hwnd) {
            if let Some(&evict_key) = guard.keys().next() {
                guard.remove(&evict_key);
            }
        }
        guard.insert(hwnd, snap);
    }
}

pub fn take_snapshot(hwnd: isize) -> Option<WindowSnapshot> {
    let cache = SNAPSHOT_CACHE.get_or_init(|| Mutex::new(HashMap::new()));
    cache.lock().ok().and_then(|mut guard| guard.remove(&hwnd))
}

/// Captures a top-down 32-bit BGRA snapshot of a visible window via PrintWindow.
pub fn capture_window(raw_hwnd: isize) -> Option<WindowSnapshot> {
    unsafe {
        let hwnd = raw_hwnd as HWND;
        if IsWindow(hwnd) == 0 || IsWindowVisible(hwnd) == 0 {
            return None;
        }

        let mut rect: RECT = zeroed();
        if GetWindowRect(hwnd, &mut rect) == 0 {
            return None;
        }
        let width = rect.right - rect.left;
        let height = rect.bottom - rect.top;
        if rect.left <= -10000 || rect.top <= -10000 || width < 40 || height < 40 || width > 4096 || height > 4096 {
            return None;
        }

        let screen_dc = GetDC(null_mut());
        if screen_dc.is_null() {
            return None;
        }
        let mem_dc = CreateCompatibleDC(screen_dc);
        if mem_dc.is_null() {
            ReleaseDC(null_mut(), screen_dc);
            return None;
        }

        let mut bmi: BITMAPINFO = zeroed();
        bmi.bmiHeader = BITMAPINFOHEADER {
            biSize: size_of::<BITMAPINFOHEADER>() as u32,
            biWidth: width,
            biHeight: -height, // top-down DIB
            biPlanes: 1,
            biBitCount: 32,
            biCompression: BI_RGB,
            ..zeroed()
        };

        let mut bits: *mut std::ffi::c_void = null_mut();
        let hbm = CreateDIBSection(mem_dc, &bmi, DIB_RGB_COLORS, &mut bits, null_mut(), 0);
        if hbm.is_null() || bits.is_null() {
            DeleteDC(mem_dc);
            ReleaseDC(null_mut(), screen_dc);
            return None;
        }

        let old_obj = SelectObject(mem_dc, hbm);
        let pixel_count = (width as usize) * (height as usize);
        let stride = (pixel_count / 256).max(1);

        let count_non_zero = |slice: &[u32]| -> usize {
            let mut n = 0usize;
            let mut idx = 0usize;
            while idx < slice.len() {
                if (slice[idx] & 0x00FF_FFFF) != 0 {
                    n += 1;
                }
                idx += stride;
            }
            n
        };

        // Fast path: live screen BitBlt (<1ms, avoids blocking cross-process PrintWindow on Electron/GPU apps)
        let mut ok = BitBlt(
            mem_dc,
            0,
            0,
            width,
            height,
            screen_dc,
            rect.left,
            rect.top,
            SRCCOPY,
        );
        let src = std::slice::from_raw_parts(bits as *const u32, pixel_count);
        let mut non_zero_samples = if ok != 0 { count_non_zero(src) } else { 0 };

        if non_zero_samples < 4 {
            ok = PrintWindow(hwnd, mem_dc, PW_RENDERFULLCONTENT);
            non_zero_samples = if ok != 0 { count_non_zero(src) } else { 0 };
        }

        let result = if ok != 0 {
            if non_zero_samples < 4 {
                None
            } else if width > MAX_SNAPSHOT_WIDTH {
                // Downsample 2x directly from DIB (4x less RAM, faster Genie warp)
                let ds_w = (width / 2).max(1);
                let ds_h = (height / 2).max(1);
                let mut ds_pixels = Vec::with_capacity((ds_w as usize) * (ds_h as usize));
                let w_usize = width as usize;
                for y in 0..ds_h {
                    let row = ((y * 2) as usize) * w_usize;
                    for x in 0..ds_w {
                        ds_pixels.push(src[row + (x * 2) as usize] | 0xFF00_0000);
                    }
                }
                Some(WindowSnapshot {
                    width: ds_w,
                    height: ds_h,
                    rect,
                    pixels: ds_pixels,
                })
            } else {
                let mut pixels = Vec::with_capacity(pixel_count);
                for &px in src {
                    pixels.push(px | 0xFF00_0000);
                }
                Some(WindowSnapshot {
                    width,
                    height,
                    rect,
                    pixels,
                })
            }
        } else {
            None
        };

        SelectObject(mem_dc, old_obj);
        DeleteObject(hbm);
        DeleteDC(mem_dc);
        ReleaseDC(null_mut(), screen_dc);

        result
    }
}

unsafe extern "system" fn genie_wnd_proc(
    hwnd: HWND,
    msg: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    DefWindowProcW(hwnd, msg, wparam, lparam)
}

fn ensure_overlay_class() -> bool {
    if CLASS_REGISTERED.load(Ordering::Acquire) {
        return true;
    }
    unsafe {
        let class_name = wide("PavilionGenieOverlayClass");
        let wc = WNDCLASSW {
            lpfnWndProc: Some(genie_wnd_proc),
            hInstance: GetModuleHandleW(null()),
            lpszClassName: class_name.as_ptr(),
            ..zeroed()
        };
        if RegisterClassW(&wc) != 0 || GetLastError() == ERROR_CLASS_ALREADY_EXISTS {
            CLASS_REGISTERED.store(true, Ordering::Release);
            true
        } else {
            false
        }
    }
}

struct OverlayGuard(HWND);
impl Drop for OverlayGuard {
    fn drop(&mut self) {
        if !self.0.is_null() {
            unsafe {
                DestroyWindow(self.0);
            }
        }
    }
}

/// Plays a 60 FPS 2-phase macOS Genie S-curve funnel warp from `snap.rect` into `(target_x, target_y)`.
/// - `on_first_frame` runs right after Frame 0 is committed on-screen (for flicker-free window hiding).
/// - `on_last_frame` runs right after the final frame is committed, BEFORE destroying the overlay
///   (for flicker-free window restoration on reverse Genie).
pub fn play_genie_with_hooks<F1, F2>(
    snap: &WindowSnapshot,
    target_x: i32,
    target_y: i32,
    reverse: bool,
    mut on_first_frame: F1,
    mut on_last_frame: F2,
) -> bool
where
    F1: FnMut(),
    F2: FnMut(),
{
    if !ensure_overlay_class() {
        return false;
    }

    let (target_x, target_y) = if let Some((dx, dy, dw, dh)) = crate::shell::dock_rect() {
        let clamped_x = target_x.clamp(dx, dx + dw);
        let clamped_y = (dy + dh - 28).max(dy);
        (clamped_x, clamped_y)
    } else {
        (target_x, target_y)
    };

    let win_left = snap.rect.left;
    let win_top = snap.rect.top;
    let win_right = snap.rect.right;
    let win_bottom = snap.rect.bottom;
    if win_left <= -10000 || win_top <= -10000 || win_right <= win_left || win_bottom <= win_top {
        return false;
    }

    let slot_left = target_x - DOCK_SLOT_HALF_W as i32 - 4;
    let slot_right = target_x + DOCK_SLOT_HALF_W as i32 + 4;

    let canvas_left = win_left.min(slot_left) - 2;
    let canvas_top = win_top.min(target_y) - 2;
    let canvas_right = win_right.max(slot_right) + 2;
    let canvas_bottom = win_bottom.max(target_y + 4) + 2;

    let canvas_w = (canvas_right - canvas_left).max(16);
    let canvas_h = (canvas_bottom - canvas_top).max(16);
    if canvas_w > 4200 || canvas_h > 4200 {
        return false;
    }

    unsafe {
        let class_name = wide("PavilionGenieOverlayClass");
        let title = wide("Pavilion Genie");
        let ex_style = WS_EX_LAYERED
            | WS_EX_TRANSPARENT
            | WS_EX_TOPMOST
            | WS_EX_TOOLWINDOW
            | WS_EX_NOACTIVATE;

        let overlay = CreateWindowExW(
            ex_style,
            class_name.as_ptr(),
            title.as_ptr(),
            WS_POPUP,
            canvas_left,
            canvas_top,
            canvas_w,
            canvas_h,
            null_mut(),
            null_mut(),
            GetModuleHandleW(null()),
            null(),
        );
        if overlay.is_null() {
            return false;
        }
        let _guard = OverlayGuard(overlay);
        let mut pump_msg: MSG = zeroed();

        let screen_dc = GetDC(null_mut());
        if screen_dc.is_null() {
            return false;
        }
        let mem_dc = CreateCompatibleDC(screen_dc);
        if mem_dc.is_null() {
            ReleaseDC(null_mut(), screen_dc);
            return false;
        }

        let mut bmi: BITMAPINFO = zeroed();
        bmi.bmiHeader = BITMAPINFOHEADER {
            biSize: size_of::<BITMAPINFOHEADER>() as u32,
            biWidth: canvas_w,
            biHeight: -canvas_h,
            biPlanes: 1,
            biBitCount: 32,
            biCompression: BI_RGB,
            ..zeroed()
        };

        let mut bits: *mut std::ffi::c_void = null_mut();
        let hbm = CreateDIBSection(mem_dc, &bmi, DIB_RGB_COLORS, &mut bits, null_mut(), 0);
        if hbm.is_null() || bits.is_null() {
            DeleteDC(mem_dc);
            ReleaseDC(null_mut(), screen_dc);
            return false;
        }
        let old_obj = SelectObject(mem_dc, hbm);

        let cw = canvas_w as usize;
        let ch = canvas_h as usize;
        let dst_buf = std::slice::from_raw_parts_mut(bits as *mut u32, cw * ch);
        dst_buf.fill(0);

        let src_w = snap.width as usize;
        let src_h = snap.height as f64;
        let win_l = (win_left - canvas_left) as f64;
        let win_r = (win_right - canvas_left) as f64;
        let win_t = (win_top - canvas_top) as f64;
        let win_b = (win_bottom - canvas_top) as f64;

        let dock_l = (target_x - canvas_left) as f64 - DOCK_SLOT_HALF_W;
        let dock_r = (target_x - canvas_left) as f64 + DOCK_SLOT_HALF_W;
        let dock_y = (target_y - canvas_top) as f64;
        let total_span = (dock_y - win_t).max(1.0);

        // Precompute cosine S-curve LUT per canvas row (zero trig inside animation loop!)
        let mut s_curve_lut = vec![0.0f64; ch];
        for (y, slot) in s_curve_lut.iter_mut().enumerate() {
            let y_norm = ((y as f64 - win_t) / total_span).clamp(0.0, 1.0);
            let y_shaped = y_norm.powf(1.22);
            *slot = 0.5 - 0.5 * (PI * y_shaped).cos();
        }

        let blend = BLENDFUNCTION {
            BlendOp: AC_SRC_OVER as u8,
            BlendFlags: 0,
            SourceConstantAlpha: 255,
            AlphaFormat: AC_SRC_ALPHA as u8,
        };
        let pt_dst = POINT {
            x: canvas_left,
            y: canvas_top,
        };
        let pt_src = POINT { x: 0, y: 0 };
        let size = SIZE {
            cx: canvas_w,
            cy: canvas_h,
        };

        let _is_large_canvas = (canvas_w as i64 * canvas_h as i64) > 1_000_000;
        let mut prev_y_start: i32 = 0;
        let mut prev_y_end: i32 = -1;
        let mut first_hook_fired = false;
        let mut restore_fired_at: Option<Instant> = None;

        // Match monitor refresh rate automatically (0 = Auto) or use user-selected target FPS
        let user_fps = ANIMATION_FPS.load(Ordering::Relaxed);
        let raw_hz = GetDeviceCaps(screen_dc, VREFRESH as i32);
        let monitor_hz = if raw_hz >= 30 && raw_hz <= 360 {
            raw_hz as f64
        } else {
            60.0
        };
        let refresh_hz = if user_fps == 0 {
            monitor_hz
        } else {
            user_fps.clamp(30, 240) as f64
        };
        let frame_budget_ms = 1000.0 / refresh_hz;
        let _timer_guard = HighResTimerGuard::acquire();
        let _native_anim_guard = NativeAnimSuppressGuard::acquire();

        let anim_start = Instant::now();
        loop {
            let frame_start = Instant::now();
            let elapsed = if !first_hook_fired {
                0.0
            } else {
                anim_start.elapsed().as_secs_f64() * 1000.0
            };
            let base_dur_ms = (GENIE_DURATION_MS_CFG.load(Ordering::Relaxed).clamp(180, 750)) as f64;
            let dur_ms = if is_large_canvas { base_dur_ms.min(280.0) } else { base_dur_ms };
            let raw_t = (elapsed / dur_ms).clamp(0.0, 1.0);
            let p = if reverse { 1.0 - raw_t } else { raw_t };

            // True 2-phase macOS Genie physics:
            // Phase 1 (0.00 -> 0.42): bottom stretches into curved S-funnel touching the dock icon
            // Phase 2 (0.26 -> 1.00): top accelerates down through the fixed S-curve funnel walls
            let pinch = smoothstep(p / 0.42);
            let bottom_t = smoothstep(p / 0.44);
            let slide_lin = ((p - 0.26) / 0.74).clamp(0.0, 1.0);
            let slide = slide_lin.powf(1.65);

            let cur_top = lerp_f64(win_t, dock_y, slide);
            let cur_bottom = lerp_f64(win_b, dock_y, bottom_t).max(cur_top + 1.0);
            let cur_h = (cur_bottom - cur_top).max(1.0);

            let global_alpha = if p > 0.90 {
                ((1.0 - (p - 0.90) / 0.10).clamp(0.0, 1.0) * 255.0).round() as u32
            } else {
                255
            };

            let y_start = (cur_top.floor() as i32).clamp(0, canvas_h - 1);
            let y_end = (cur_bottom.ceil() as i32).clamp(0, canvas_h - 1);

            // Clear only dirty rows outside the new active Y band
            if prev_y_end >= prev_y_start {
                if y_start > prev_y_start {
                    let clear_end = (y_start - 1).min(prev_y_end);
                    if clear_end >= prev_y_start {
                        dst_buf[(prev_y_start as usize * cw)..=((clear_end as usize) * cw + cw - 1)]
                            .fill(0);
                    }
                }
                if y_end < prev_y_end {
                    let clear_start = (y_end + 1).max(prev_y_start);
                    if prev_y_end >= clear_start {
                        dst_buf
                            [(clear_start as usize * cw)..=((prev_y_end as usize) * cw + cw - 1)]
                            .fill(0);
                    }
                }
            }

            let inv_cur_h = (src_h - 1.0) / cur_h;
            let src_max_x_fp = ((src_w.saturating_sub(1)) << 16) as u64;

            for y in y_start..=y_end {
                let yu = y as usize;
                let dst_row = &mut dst_buf[yu * cw..(yu + 1) * cw];

                let v_row = ((y as f64 - cur_top) * inv_cur_h).clamp(0.0, src_h - 1.0);
                let src_y = v_row as usize;
                let src_row = &snap.pixels[src_y * src_w..(src_y + 1) * src_w];

                let curve = s_curve_lut[yu] * pinch;
                let row_l = lerp_f64(win_l, dock_l, curve);
                let row_r = lerp_f64(win_r, dock_r, curve);
                let row_w = row_r - row_l;
                if row_w < 1.0 {
                    dst_row.fill(0);
                    continue;
                }

                let x_start = (row_l.floor() as i32).clamp(0, canvas_w - 1) as usize;
                let x_end = (row_r.ceil() as i32).clamp(0, canvas_w - 1) as usize;

                if x_start > 0 {
                    dst_row[..x_start].fill(0);
                }
                if x_end + 1 < cw {
                    dst_row[x_end + 1..].fill(0);
                }

                // 16.16 fixed-point horizontal stepping (zero float math per pixel!)
                let du_fp = ((src_max_x_fp as f64) / row_w) as u64;
                let mut u_fp = (((x_start as f64 - row_l).max(0.0) / row_w) * (src_max_x_fp as f64))
                    as u64;

                if global_alpha == 255 {
                    // Left edge 1px AA
                    let left_cov = (x_start as f64 - row_l + 0.5).clamp(0.0, 1.0);
                    let sx0 = ((u_fp >> 16) as usize).min(src_w - 1);
                    dst_row[x_start] =
                        scale_pixel_alpha(src_row[sx0], (left_cov * 255.0).round() as u32);
                    u_fp += du_fp;

                    // Fast opaque interior copy (no alpha blending!)
                    if x_end > x_start + 1 {
                        for px_dst in &mut dst_row[x_start + 1..x_end] {
                            let sx = ((u_fp >> 16) as usize).min(src_w - 1);
                            *px_dst = src_row[sx];
                            u_fp += du_fp;
                        }
                    }

                    // Right edge 1px AA
                    if x_end > x_start {
                        let right_cov = (row_r - x_end as f64 + 0.5).clamp(0.0, 1.0);
                        let sx_last = ((u_fp >> 16) as usize).min(src_w - 1);
                        dst_row[x_end] = scale_pixel_alpha(
                            src_row[sx_last],
                            (right_cov * 255.0).round() as u32,
                        );
                    }
                } else {
                    for x in x_start..=x_end {
                        let sx = ((u_fp >> 16) as usize).min(src_w - 1);
                        dst_row[x] = scale_pixel_alpha(src_row[sx], global_alpha);
                        u_fp += du_fp;
                    }
                }
            }

            prev_y_start = y_start;
            prev_y_end = y_end;

            while PeekMessageW(&mut pump_msg, overlay, 0, 0, PM_REMOVE) != 0 {
                TranslateMessage(&pump_msg);
                DispatchMessageW(&pump_msg);
            }

            UpdateLayeredWindow(
                overlay,
                screen_dc,
                &pt_dst,
                &size,
                mem_dc,
                &pt_src,
                0,
                &blend,
                ULW_ALPHA,
            );

            if !first_hook_fired {
                first_hook_fired = true;
                ShowWindow(overlay, SW_SHOWNOACTIVATE);
                on_first_frame();
            }

            if reverse && restore_fired_at.is_none() && raw_t >= 0.65 {
                on_last_frame();
                restore_fired_at = Some(Instant::now());
            }

            if raw_t >= 1.0 {
                break;
            }

            // Clean sleep pacing (zero busy-spin on CPU core)
            let frame_ms = frame_start.elapsed().as_secs_f64() * 1000.0;
            let remain_ms = frame_budget_ms - frame_ms;
            if remain_ms >= 1.0 {
                thread::sleep(Duration::from_millis(remain_ms.floor() as u64));
            }
        }

        // Fire final hook while overlay is still opaque on top, then sync with DWM vsync
        // and cross-fade overlay out smoothly so the restored live app never blinks or flashes
        let restore_started = match restore_fired_at {
            Some(t) => t,
            None => {
                on_last_frame();
                Instant::now()
            }
        };
        if reverse {
            // Adaptive real-time wait (not just 3 vsyncs) so Chromium/Electron/GPU apps finish
            // painting their swapchain surface even on 120Hz/144Hz/165Hz monitors.
            let min_wait = Duration::from_millis(35);
            let _ = DwmFlush();
            while restore_started.elapsed() < min_wait {
                let _ = DwmFlush();
                let left = min_wait.saturating_sub(restore_started.elapsed());
                if left.is_zero() {
                    break;
                }
                thread::sleep(left.min(Duration::from_millis(8)));
            }
            for fade_alpha in [180u8, 80u8] {
                let fade_blend = BLENDFUNCTION {
                    BlendOp: AC_SRC_OVER as u8,
                    BlendFlags: 0,
                    SourceConstantAlpha: fade_alpha,
                    AlphaFormat: AC_SRC_ALPHA as u8,
                };
                UpdateLayeredWindow(
                    overlay,
                    screen_dc,
                    &pt_dst,
                    &size,
                    mem_dc,
                    &pt_src,
                    0,
                    &fade_blend,
                    ULW_ALPHA,
                );
                let _ = DwmFlush();
            }
        }

        SelectObject(mem_dc, old_obj);
        DeleteObject(hbm);
        DeleteDC(mem_dc);
        ReleaseDC(null_mut(), screen_dc);
    }

    true
}

pub fn play_genie(snap: &WindowSnapshot, target_x: i32, target_y: i32, reverse: bool) -> bool {
    play_genie_with_hooks(snap, target_x, target_y, reverse, || {}, || {})
}

unsafe extern "system" fn win_event_callback(
    _hook: HWINEVENTHOOK,
    event: u32,
    hwnd: HWND,
    id_object: i32,
    _id_child: i32,
    _event_thread: u32,
    _event_time: u32,
) {
    if id_object != 0 || hwnd.is_null() {
        return;
    }

    if event == EVENT_SYSTEM_FOREGROUND {
        let mut fg_pid: u32 = 0;
        GetWindowThreadProcessId(hwnd, &mut fg_pid);
        if fg_pid != 0 && fg_pid != std::process::id() {
            let ex = GetWindowLongW(hwnd, GWL_EXSTYLE) as u32;
            if (ex & WS_EX_TOOLWINDOW) == 0 {
                LAST_ACTIVE_HWND.store(hwnd as isize, Ordering::Relaxed);
            }
        }
        return;
    }

    if !is_genie_enabled() || event != EVENT_SYSTEM_MINIMIZESTART {
        return;
    }

    let raw_hwnd = hwnd as isize;
    if crate::taskbar::is_animating_hwnd(raw_hwnd) {
        return;
    }

    let mut pid: u32 = 0;
    GetWindowThreadProcessId(hwnd, &mut pid);
    if pid == 0 || pid == std::process::id() {
        return;
    }

    let ex_style = GetWindowLongW(hwnd, GWL_EXSTYLE) as u32;
    if (ex_style & WS_EX_TOOLWINDOW) != 0 {
        return;
    }

    let title_len = GetWindowTextLengthW(hwnd);
    if title_len <= 0 {
        return;
    }
    let mut buf = vec![0u16; (title_len as usize) + 1];
    let copied = GetWindowTextW(hwnd, buf.as_mut_ptr(), buf.len() as i32);
    if copied > 0 {
        let title = String::from_utf16_lossy(&buf[..copied as usize]);
        if title.starts_with("Pavilion ") {
            return;
        }
    }

    // Never block the OS WinEvent hook thread with synchronous PrintWindow/BitBlt capture.
    // Dock/TopBar minimize runs Genie directly before hiding; native '-' button lets Windows
    // minimize instantaneously with zero stutter or double-animation.
    let _ = raw_hwnd;
}

/// Starts a background WinEvent hook listening to native window minimize buttons (`—`).
fn seed_initial_active_hwnd() {
    unsafe {
        let my_pid = std::process::id();
        let is_valid_app = |hwnd: HWND| -> bool {
            if hwnd.is_null() || IsWindow(hwnd) == 0 || IsWindowVisible(hwnd) == 0 {
                return false;
            }
            let mut pid: u32 = 0;
            GetWindowThreadProcessId(hwnd, &mut pid);
            if pid == 0 || pid == my_pid {
                return false;
            }
            let ex = GetWindowLongW(hwnd, GWL_EXSTYLE) as u32;
            if (ex & WS_EX_TOOLWINDOW) != 0 {
                return false;
            }
            if !GetWindow(hwnd, GW_OWNER).is_null() {
                return false;
            }
            GetWindowTextLengthW(hwnd) > 0
        };

        let fg = GetForegroundWindow();
        if is_valid_app(fg) {
            LAST_ACTIVE_HWND.store(fg as isize, Ordering::Relaxed);
            return;
        }
        let mut cur = GetTopWindow(null_mut());
        while !cur.is_null() {
            if is_valid_app(cur) {
                LAST_ACTIVE_HWND.store(cur as isize, Ordering::Relaxed);
                return;
            }
            cur = GetWindow(cur, GW_HWNDNEXT);
        }
    }
}

pub fn start_minimize_hook() {
    if HOOK_STARTED.swap(true, Ordering::SeqCst) {
        return;
    }
    // Pre-seed active window & pre-register Genie overlay class so first interaction has 0ms cold-start
    seed_initial_active_hwnd();
    let _ = ensure_overlay_class();

    thread::spawn(|| unsafe {
        let _fg_hook = SetWinEventHook(
            EVENT_SYSTEM_FOREGROUND,
            EVENT_SYSTEM_FOREGROUND,
            null_mut(),
            Some(win_event_callback),
            0,
            0,
            WINEVENT_OUTOFCONTEXT | WINEVENT_SKIPOWNPROCESS,
        );
        let hook = SetWinEventHook(
            EVENT_SYSTEM_MINIMIZESTART,
            EVENT_SYSTEM_MINIMIZESTART,
            null_mut(),
            Some(win_event_callback),
            0,
            0,
            WINEVENT_OUTOFCONTEXT | WINEVENT_SKIPOWNPROCESS,
        );
        if hook.is_null() {
            HOOK_STARTED.store(false, Ordering::SeqCst);
            return;
        }

        let mut msg: MSG = zeroed();
        while GetMessageW(&mut msg, null_mut(), 0, 0) > 0 {
            TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
    });
}