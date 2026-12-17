# Pavilion Space

Custom desktop shell for Windows — a macOS-inspired **top bar** and **floating auto-hide dock**, built with Tauri v2 + React + TypeScript + Rust.

## Features

- **Top bar:**
  - Power button (quit with native confirmation dialog and automatic Windows taskbar restoration).
  - Live active window title (`GetForegroundWindow`) and global menu (`File / Edit / View / Apps`).
  - Live network speed and total session transfer (`sysinfo`).
  - Live Windows master volume with **click-to-mute toggle** (Core Audio `IAudioEndpointVolume`).
  - Live battery percentage and charging indicator (`GetSystemPowerStatus`, automatically hidden on desktop PCs without a battery).
  - Live date & clock.
- **Dynamic Auto-Hide Dock:**
  - Automatically mirrors your **pinned Windows Taskbar shortcuts** (`User Pinned\TaskBar`) and **running Win32 & Microsoft Store (UWP) apps** (`EnumWindows` + `EnumChildWindows` + `GetApplicationUserModelId`).
  - Extracts crisp 64×64 native Windows icons via `IShellItemImageFactory` (with `SHGetFileInfoW` fallback and in-memory caching).
  - Clicking an icon focuses/restores its running window or launches the app/UWP package; running apps display a glowing indicator dot.
  - Dedicated **Recycle Bin** icon pinned to the right edge behind a macOS-style divider.
  - **Auto-hide enabled by default:** smoothly slides away after 420 ms when the cursor leaves, reveals when touching the bottom edge of the monitor, stays 100% click-through while hidden, and frees the bottom work area so maximized windows fill the screen.
- **Native Windows Taskbar Replacement:**
  - Hides `Shell_TrayWnd` / `Shell_SecondaryTrayWnd` while running and restores them cleanly on exit (including abrupt termination/restarts via a lightweight watchdog process).
  - Reserves screen edges via the Win32 **AppBar** API (`ABE_TOP` 30 px; `ABE_BOTTOM` 64 px when auto-hide is disabled).
- **Event-Driven Rust Architecture:**
  - A single Rust background monitor pushes Tauri events (`pavilion://active-window`, `pavilion://network`, `pavilion://system-status`, `pavilion://taskbar`, `pavilion://dock-visibility`) **only when state changes** — zero JS `setInterval` polling and zero redundant IPC serialization when idle.
  - Optimized release profile (`opt-level = 3`, `lto = "fat"`, `codegen-units = 1`, `panic = "abort"`, `strip = true`).

## Environment Variables

| Variable | Effect |
| --- | --- |
| `PAVILION_KEEP_TASKBAR=1` | Keep the native Windows taskbar visible (no AppBar registered). |
| `PAVILION_DOCK_AUTOHIDE=0` | Disable dock auto-hide (dock stays permanently visible and reserves `ABE_BOTTOM` work area). |

## Screens / Entry Points

| Entry | Purpose |
| --- | --- |
| `index.html` (`src/preview.tsx`) | Browser design preview (reference canvas + static top bar & dock) |
| `topbar.html` (`src/windows/topbar.tsx`) | Transparent overlay window: top bar |
| `dock.html` (`src/windows/dock.tsx`) | Transparent overlay window: dock |

In the browser preview the Tauri API is not available, so the UI falls back to static reference data (`15.9 KB/s Σ 3.59 GB`, title `Nautilus`, 12 reference dock icons).

## Development

```bash
npm install

# Design preview in a normal browser (http://localhost:1420)
npm run dev

# Run as real overlay windows on Windows (Tauri)
npm run app:dev

# Optimized production build (LTO + strip)
npm run build
npm run app:build
```

Requirements for the Tauri app: Rust (MSVC toolchain), Visual Studio C++ Build Tools, WebView2 runtime (pre-installed on Windows 11).

## Architecture Overview

- `src-tauri/src/lib.rs` — Creates the borderless, transparent, always-on-top overlay windows, runs the unified event-driven system monitor, and registers Tauri commands (`network_stats`, `active_window`, `dock_visible`, `get_system_status`, `toggle_mute`, `taskbar_items`, `activate_taskbar_item`, `launch_dock_app`, `quit_app`).
- `src-tauri/src/shell.rs` — Win32 integration: zero-allocation tray hiding & watchdog restore, AppBar work-area reservation, dynamic click-through bounds, and auto-hide cursor state machine.
- `src-tauri/src/taskbar.rs` — Reads pinned Taskbar `.lnk` shortcuts and running Win32/UWP windows, resolves UWP AUMIDs, extracts & caches 64×64 PNG icons, computes change fingerprints, and activates/launches apps.
- `src-tauri/src/system_status.rs` — Reads Windows battery status (`GetSystemPowerStatus`) and master volume/mute state (`IAudioEndpointVolume`).

## Roadmap

- [x] Design tokens + top bar & dock UI
- [x] Browser preview page
- [x] Tauri transparent overlay windows
- [x] Hide native taskbar / AppBar reservation + DPI handling + watchdog restore
- [x] Click-through transparent areas outside the dock pill
- [x] Dynamic Windows Taskbar & Microsoft Store (UWP) icons + Recycle Bin
- [x] Smooth auto-hide bottom dock
- [x] Live network stats, active window title, battery status, and volume/mute control
- [x] Event-driven Rust monitor (zero JS polling) & LTO release optimization
- [ ] Fullscreen app detection (auto-pause top bar & dock trigger during games/videos)
- [ ] Hover/active dropdown menus for top bar & right-click context menu on dock
- [ ] Multi-monitor support
- [ ] Settings window, theme JSON/CSS, widgets
- [ ] Installer / MSIX packaging & code signing

## Design Reference

- Top bar: `30px` black bar, white Inter SemiBold text. Left: power `13px`, app name bold, menus. Right: green `7px` dot, `ArrowDownUp` + speed + `Σ` total, orange mic, Wi-Fi, volume/mute, battery, `MMM d`, `h:mm AM`.
- Dock: black pill `radius 18px`, `40px` icons, `10px` radius, `6px` gap, centered at bottom, subtle divider + Recycle Bin on the right. Running indicator: `4px` white dot below icon.
- Palette: pink `#ff8ac7`, cyan `#55c6f6`, yellow `#ffe34d`, ink `#1b3a5b`.

## License

AGPL-3.0 — see [LICENSE](LICENSE).
