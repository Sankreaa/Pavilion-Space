# Pavilion Space

Custom macOS-inspired desktop shell for Windows 10/11 — featuring a **Top Bar**, **Floating Auto-Hide Dock**, **Start Menu**, **Moodboard & Visual Workspace**, **Hybrid Maximized Title Bar**, **Native macOS Genie Effect**, **Global Spotlight Launcher**, **Control Center**, **Per-App Volume Mixer**, **Focus Mini Pill**, **Kana Pop Minigame**, and a **4-Tab Pavilion Settings App**, built with **Tauri v2 + React + TypeScript + Rust (Win32)**.

## Features

### Top Bar
- **Hybrid Maximized Title Bar & Windows Controls (`— □ ×`)** — Merges maximized classic Win32 apps cleanly into the Top Bar by hiding redundant native title bars, provides monochrome Windows-default minimize (via Genie), maximize/restore, and close controls at the far right, and automatically hides the Top Bar on maximized tabbed apps (Chrome, Edge, Explorer, VS Code, Discord, Spotify) with top-edge hover peek.
- **Global Spotlight Quick Launcher** — Triggered from any app via a configurable Win32 global hotkey (default `Alt + Space`, customizable in Settings), with debounced Start Menu `.lnk` app search, built-in quick math calculator, and full keyboard navigation.
- **True-Center Now Playing** — Dead-centered Windows GSMTC media pill with an interactive playback popover (`Prev / Play-Pause / Next`).
- **Focus Mini Pill** — Built-in **Pomodoro** (Focus / Short Break / Long Break), custom **Timer**, and **Stopwatch** with laps, plus 100% offline **Ambient Focus Sounds** (Rain, Ocean Waves, Fireplace, Cafe, White Noise) synthesized via Web Audio API.
- **Kana Pop — Learn Japanese (`あ`)** — Standalone settings & curriculum window with **Hiragana** (46 + optional Dakuten/Handakuten & Yōon), **Katakana** (46 + optional Dakuten/Handakuten & Yōon), **Everyday Kanji (50 JLPT N5)**, and **Mixed Review**, customizable **Daily Goal (10–50/day)**, spaced-repetition tracking, dynamic reference chart, and centered always-on-top pop-up quizzes (auto-pauses in fullscreen).
- **Moodboard & Visual Workspace** — Standalone freeform canvas app (accessible from Top Bar & Spotlight) organized by **Spaces**, **Boards**, and **Templates** (Blank, Kanban, Flowchart, Personas, plus Custom Templates). Supports Sticky Notes, Text, Compressed Images, native **Link & YouTube Previews** (`moodboard.rs`), Shapes, Frames, Embedded **Kanban Boards**, **Color Swatches**, Arrow Connectors, Freehand Pen, Snap-to-Grid, Minimap, and JSON/PNG export.
- **Per-App Volume Mixer & Audio Output Switcher** — Native WASAPI `IAudioSessionManager2` per-app volume sliders and mute toggles inside the Volume popover, plus live audio output device switching.
- **Workspace Modes & Control Center** — 1-click **Normal / Work / Gaming / Study** profiles with a clickable Top Bar mode badge, plus Wi-Fi, Bluetooth, Auto-Hide Dock, Startup, Volume, and Display Brightness (WMI) controls.
- **System Monitor, Custom System Tray & Mini Calendar** — On-demand CPU, RAM, Top 3 RAM apps, **local storage drives (`C:\`, `D:\`, ...)**, and **battery time remaining**; 5-column Windows 11 background tray grid (`^`) with HD icons; interactive month calendar; and multi-monitor secondary Top Bars (`topbar-mon-{idx}`).

### Pavilion Settings Panel (4 Tabs + Search)
Standalone windowed settings app with live **Sidebar Search**, **4-language UI** (English default, Bahasa Indonesia, Japanese, Korean), and instant sync across Top Bar and Dock:
- **General** — Language selector, Auto-Hide Dock, Dock Magnification, Dock Icon Size (`S / M / L`), Genie Effect toggle, and Launch at Windows Login.
- **Appearance** — **1-Click Theme Presets** (Frost Glass, Midnight OLED, Nordic Slate, Paper Light), Theme (`Dark / Glass / Light`), Accent Swatches + **Match Windows Accent Color** (DWM registry) + **Custom Color Picker**, Opacity slider (`65%–100%`), Merge Maximized Title Bar & Auto-Hide Top Bar on Tabbed Apps toggles, Dock Style, Clock/Date/Network/Now Playing toggles, **Top Bar Widget Visibility Toggles** (Active App, Focus Pill, Kana Pop, Workspace Badge, Window Controls), and Reduce Motion.
- **Shortcuts** — Live-reloading global Spotlight hotkey selector (`Alt + Space`, `Ctrl + Space`, `Ctrl + Alt + Space`, or `Off`) plus a Quick Reference card.
- **System** — **Software Updates** (`v0.1.0` → Check GitHub), **Trim RAM Now**, **Title Bar Merge Exclusions** (skip specific `.exe` processes), Hide/Restore Windows Taskbar, Genie Speed (`280ms / 410ms / 550ms`), Dock Show Delay (`0ms / 150ms`), Export/Import JSON backup, and Restart Pavilion.

### Floating Auto-Hide Dock, Start Menu & Native Genie Effect
- **Start Menu Overlay** — Dedicated Start Menu window launched from the Dock featuring customizable **Pinned Apps**, **Recently Added** & searchable all-apps list with HD native icons, quick **Home / Documents / Pictures** folder shortcuts, Settings shortcut, and a **Power Menu** (Lock, Sleep, Restart, Shutdown, Quit Pavilion).
- **Dynamic Windows Taskbar Sync** — Combines pinned Taskbar shortcuts and running Win32/UWP windows with crisp 64×64 icons (`IShellItemImageFactory` + `SHGetFileInfoW`), wave magnification, auto-hide/auto-peek, click-through headroom, and Windows 11 Foreground Lock bypass.
- **Adaptive 60–120 Hz Native Genie Engine (`genie.rs`)** — 2-phase cosine S-curve funnel targeting the exact Dock icon position for each minimized window, backed by `winmm` 1ms high-res timer, session-only native minimize animation suppression (`SPI_SETANIMATION`, restored automatically on exit), and automatic Scale+Fade fallback for protected windows.
- **Crash-Safe Taskbar Replacement** — Reserves work area via Win32 AppBar and spawns a lightweight watchdog process that guarantees the native Windows taskbar and any merged title bars are restored cleanly on exit or crash. Optional env vars: `PAVILION_KEEP_TASKBAR=1`, `PAVILION_DOCK_AUTOHIDE=0`.

### Performance & Memory Architecture
- **Event-Driven Win32 Backend** — `SetWinEventHook` (`EVENT_SYSTEM_FOREGROUND`, `EVENT_SYSTEM_MOVESIZEEND`, `EVENT_OBJECT_LOCATIONCHANGE`) wakes the monitor thread via `Condvar` in ~0ms while keeping idle background ticks at `1000ms`, and native `wlanapi.dll` reads Wi-Fi SSID/signal with zero `netsh.exe` process spawns.
- **Smart Idle Throttling** — Hover watcher drops to `100ms` when the cursor is idle, Dock `EnumWindows` scans throttle to every 4s while auto-hidden, fullscreen apps pause background polling, and brightness/volume sliders & Spotlight search are debounced/throttled.
- **Isolated React Rendering & Low-Memory WebView2** — High-frequency Top Bar widgets (`TopBarWidgets.tsx`) are isolated with `React.memo`, `useClock` aligns strictly to minute boundaries, IPC events target specific windows (`emit_to_topbars` / `emit_to_dock`), WebView2 uses minimal cache + 64MB JS heap cap, and Rust trims working-set memory periodically and on demand.
- **Release Optimization** — `opt-level = 3`, `lto = "fat"`, `codegen-units = 1`, `panic = "abort"`, `strip = true`.

## Screens / Entry Points

| Entry | Purpose |
| ----- | ------- |
| `index.html` (`src/preview.tsx`) | Browser design preview with fallback mock values |
| `pages/topbar.html` (`src/windows/topbar.tsx`) | Transparent overlay window: Top Bar & popovers |
| `pages/dock.html` (`src/windows/dock.tsx`) | Transparent overlay window: Floating Dock |
| `pages/start-menu.html` (`src/windows/start-menu.tsx`) | Standalone Start Menu overlay window |
| `pages/moodboard.html` (`src/windows/moodboard.tsx`) | Moodboard & Visual Workspace (Spaces, Canvas, Kanban) |
| `pages/settings.html` (`src/windows/settings.tsx`) | Standalone 4-Tab Pavilion Settings window |
| `pages/japanese.html` (`src/windows/japanese.tsx`) | Kana Pop — Learn Japanese settings & reference chart |
| `pages/japanese-quiz.html` (`src/windows/japanese-quiz.tsx`) | Kana Pop always-on-top pop-up quiz window |

## Project Structure

```text
├── pages/                  # topbar.html, dock.html, start-menu.html, moodboard.html, settings.html, japanese.html, japanese-quiz.html
├── src/
│   ├── components/
│   │   ├── topbar/         # TopBar.tsx, TopBarWidgets.tsx
│   │   ├── dock/           # Dock.tsx, DockIcons.tsx
│   │   ├── startmenu/      # StartMenuWindow.tsx
│   │   ├── moodboard/      # MoodboardWindow.tsx, MoodboardHome.tsx, MoodboardSidebar.tsx, MoodboardMinimap.tsx, KanbanWidget.tsx
│   │   ├── settings/       # SettingsWindow.tsx
│   │   └── japanese/       # JapaneseWindow.tsx, JapaneseQuizPopup.tsx
│   ├── data/               # japaneseData.ts
│   ├── hooks/              # useClock.ts, useFocusTimer.ts, useSystem.ts
│   ├── i18n/               # translations.ts, japaneseI18n.ts, moodboardI18n.ts
│   ├── styles/             # tokens.css, shell.css, preview.css, dock-window.css, startmenu.css, moodboard.css
│   ├── utils/              # ambientAudio.ts
│   └── windows/            # topbar.tsx, dock.tsx, start-menu.tsx, moodboard.tsx, settings.tsx, japanese.tsx, japanese-quiz.tsx
└── src-tauri/
    └── src/
        ├── lib.rs              # Tauri commands, SetWinEventHook + Condvar monitor, global hotkey
        ├── shell.rs            # AppBar, taskbar hiding, watchdog, click-through, hover peek, Spotlight
        ├── taskbar.rs          # Dynamic taskbar sync, icons, hybrid titlebar merge & exclusions
        ├── genie.rs            # Native Win32 60–120 Hz macOS Genie engine & minimize hook
        ├── tray.rs             # On-demand Windows 11 Custom System Tray backend
        ├── media.rs            # Windows GSMTC Now Playing & playback controls
        ├── moodboard.rs        # Moodboard JSON persistence & native link/YouTube/image preview fetcher
        └── system_status.rs    # WASAPI volume/app mixer, native wlanapi Wi-Fi, disks, battery, DWM accent, CPU/RAM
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

## License

AGPL-3.0 — see [LICENSE](LICENSE).
