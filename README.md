# Pavilion Space

Custom macOS-inspired desktop shell for Windows 10/11 — featuring a **Top Bar**, **Floating Auto-Hide Dock**, **Native macOS Genie Effect**, **Spotlight Quick Launcher**, **Control Center**, **Custom System Tray**, and a **3-Tab Pavilion Settings Panel**, built with **Tauri v2 + React + TypeScript + Rust (Win32)**.

## Features

### Top Bar
- **True-Center Now Playing** — Absolutely dead-centered Windows GSMTC media pill regardless of left/right cluster widths, with an interactive playback popover (`Prev / Play-Pause / Next`) and visibility toggle.
- **Global Menu & Productivity Actions** — Active window title plus `File / Edit / View / Apps` dropdowns featuring **Clipboard History (`Win+V`)** and **Window Snapping (`Left / Right / Center / Maximize`)**.
- **Spotlight Quick Launcher** — Instant Start Menu `.lnk` application search, safe built-in math calculator, and keyboard navigation (`↑/↓/Enter/Esc`) running inside the Top Bar WebView with zero extra RAM.
- **Custom System Tray Popover (`^`)** — On-demand 5-column dark-glass grid of running Windows 11 background tray apps with HD icons: left-click to open/focus, right-click for **Open / Quit**, plus a **Win Tray** button for native Windows overflow.
- **macOS Control Center** — Quick tiles for Wi-Fi, Bluetooth, Auto-Hide Dock, and Launch at Startup (`HKCU\...\Run`), plus live **Volume** and **Display Brightness (WMI)** sliders and Display / Settings / Lock Workstation shortcuts.
- **Quick Controls, System Monitor & Mini Calendar** — Interactive **Mic Mute (`eCapture`)**, **Notification Center (`Win+N`)**, live network speed/usage + on-demand CPU/RAM & Top 3 RAM apps, and an interactive month calendar.
- **Multi-Monitor Support** — Automatically spawns secondary top bars (`topbar-mon-{idx}`) across all connected displays.

### Pavilion Settings Panel (3 Tabs)
Accessible directly from the **Settings (`⚙`)** icon on the Top Bar with instant live sync between Top Bar and Dock:
- **General** — Auto-Hide Dock, Dock Magnification toggle, Dock Icon Size (`S / M / L`), Genie Animation toggle, and Launch at Windows Login.
- **Appearance** — Theme switcher (`Dark` / `Glass` / `Light`), 6 Accent Colors, Top Bar & Dock Opacity slider (`65%–100%`), Dock Corner Style (`Round` / `Pill` / `Sharp`), 24h/12h Clock format, Show Date toggle, Network Speed toggle, and **Reduce Motion** (power-saving mode).
- **System** — Live toggle to hide/restore the native Windows Taskbar, Genie Animation Speed (`280ms` / `410ms` / `550ms`), Auto-Hide Dock Show Delay (`Instant` / `150ms`), Show Now Playing toggle, **Export / Import JSON** settings backup, and **Restart Pavilion**.

### Floating Auto-Hide Dock
- **Dynamic Windows Taskbar Sync** — Combines pinned Taskbar shortcuts (`User Pinned\TaskBar`) and running Win32/UWP windows with crisp 64×64 icons (`IShellItemImageFactory` + `SHGetFileInfoW`).
- **macOS Wave Magnification & Dynamic Sizing** — GPU-accelerated hover wave (`1.32× / 1.15× / 1.05×`) and live icon sizing (`S / M / L`).
- **Auto-Hide, Auto-Peek & Click-Through** — Smooth bottom auto-hide with configurable trigger delay (`0ms` / `150ms`), automatic Dock peek when minimizing windows, transparent click-through headroom above the pill, fullscreen auto-hide, Recycle Bin + divider, and right-click context menu.

### Native macOS Genie Effect
- **60 FPS 2-Phase S-Curve Funnel (`genie.rs`)** — Precomputed cosine S-curve LUT, 16.16 fixed-point pixel loop, dirty-row clearing, configurable duration (`280ms` / `410ms` / `550ms`), and 1px edge anti-aliasing for both **Minimize** and **Restore**.
- **Zero-Flicker Handoff** — Commits Frame 0 on-screen before hiding the real window (`SW_HIDE` → `SW_SHOWMINNOACTIVE`), avoiding competing Windows DWM animations, with automatic **Scale + Fade** fallback for DRM/protected windows.
- **Native Minimize (`—`) Button Hook** — Listens to `EVENT_SYSTEM_MINIMIZESTART` via `SetWinEventHook` so minimizing any window via its native title bar button also triggers the Genie animation.

### Native Taskbar Replacement & Crash Safety
- Hides `Shell_TrayWnd` / `Shell_SecondaryTrayWnd` while running (toggleable live from **Settings → System**) and reserves screen work area via the Win32 **AppBar** API (`ABE_TOP` / `ABE_BOTTOM`).
- Spawns a lightweight watchdog process that guarantees the native Windows taskbar is restored even after an abrupt crash or dev restart.
- Optional environment variables:
  - `PAVILION_KEEP_TASKBAR=1` — Keep the native Windows taskbar visible.
  - `PAVILION_DOCK_AUTOHIDE=0` — Keep the dock permanently visible and reserve bottom work area.

### Performance & Memory Optimization
- **Zero Idle JS Polling** — Background monitoring runs in an event-driven Rust thread (`start_system_monitor`) that only emits IPC events on change; System Monitor & System Tray query strictly on-demand, and `useClock` skips unchanged minute ticks.
- **Low-Memory WebView2** — Uniform Chromium flags across all overlay windows (`--js-flags=--max-old-space-size=64`, minimal disk/media cache, disabled unused background features).
- **Bounded Rust Caches & Working Set Trim** — 2× downsampled Genie snapshots capped at 6 windows, `ICON_CACHE` capped at 128 entries, idle `sysinfo::System` auto-dropped after 15s, fullscreen polling pause, adaptive dock sleep intervals, and periodic Win32 `SetProcessWorkingSetSize` trimming.
- **Release Optimization** — `opt-level = 3`, `lto = "fat"`, `codegen-units = 1`, `panic = "abort"`, `strip = true`.

## Screens / Entry Points

| Entry | Purpose |
| ----- | ------- |
| `index.html` (`src/preview.tsx`) | Browser design preview with fallback mock values |
| `topbar.html` (`src/windows/topbar.tsx`) | Transparent overlay window: Top Bar & popovers |
| `dock.html` (`src/windows/dock.tsx`) | Transparent overlay window: Floating Dock |

## Project Structure

```text
├── src/
│   ├── components/       # TopBar.tsx, Dock.tsx, DockIcons.tsx
│   ├── hooks/            # useClock.ts, useSystem.ts (IPC + PavilionPrefs sync)
│   ├── styles/           # tokens.css, shell.css, preview.css
│   └── windows/          # topbar.tsx, dock.tsx, dock-window.css
└── src-tauri/
    └── src/
        ├── lib.rs            # Tauri commands, overlay setup, event-driven monitor
        ├── shell.rs          # AppBar, taskbar hiding, watchdog, click-through, snapping, Spotlight
        ├── taskbar.rs        # Dynamic taskbar sync, icons, Genie/Scale+Fade transitions
        ├── genie.rs          # Native Win32 60 FPS macOS Genie engine & minimize hook
        ├── tray.rs           # On-demand Windows 11 Custom System Tray backend
        ├── media.rs          # Windows GSMTC Now Playing & playback controls
        └── system_status.rs  # Volume, Mic Mute, Brightness (WMI), Wi-Fi, Battery, CPU/RAM
```

## Development

```bash
npm install

# Design preview in a normal browser (http://localhost:1420)
npm run dev

# Run as real overlay windows on Windows (Tauri)
npm run app:dev

# Production build (.exe + installer)
npm run app:build
```

**Build outputs:**
- Portable executable: `src-tauri/target/release/pavilion-space.exe`
- Installer (`.exe` / `.msi`): `src-tauri/target/release/bundle/`

**Requirements:** Windows 10/11, Node.js, Rust (MSVC toolchain), Visual Studio C++ Build Tools, and WebView2 Runtime (pre-installed on Windows 11).

## Roadmap

- [x] Design tokens + Top Bar & Floating Dock UI
- [x] Browser preview page & Tauri transparent overlay windows
- [x] Dynamic Windows taskbar sync (pinned + Win32/UWP running apps + HD icons)
- [x] Native taskbar replacement, AppBar work area, DPI handling & watchdog
- [x] Click-through transparent areas, Auto-Hide Dock, Auto-Peek & fullscreen detection
- [x] Multi-monitor secondary Top Bars
- [x] Now Playing (GSMTC), Control Center, System Monitor & Mini Calendar
- [x] Native macOS Genie Effect (Minimize + Restore + native `—` button hook + speed control)
- [x] Custom System Tray Popover for Windows 11
- [x] Spotlight Quick Launcher (Start Menu search + instant calculator)
- [x] Display Brightness slider (WMI), Mic Mute (`eCapture`), Notification Center (`Win+N`), Clipboard History (`Win+V`) & Window Snapping
- [x] Dock Wave Magnification & dynamic icon sizing (`S / M / L`)
- [x] 3-Tab Pavilion Settings Panel (General, Appearance, System) + JSON Export/Import backup
- [x] WebView2 & Rust RAM optimization
- [ ] Global Spotlight hotkey (`Alt + Space`)
- [x] Audio Output Device switcher in Control Center
- [ ] Code signing & auto-updater

## License

AGPL-3.0 — see [LICENSE](LICENSE).