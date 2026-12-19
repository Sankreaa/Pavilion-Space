<div align="center">

# Pavilion Space

**A fast, native-feeling macOS-inspired desktop shell for Windows 10 & 11.**

Built with **Tauri v2**, **Rust (Win32 / WinRT)**, **React 19**, **TypeScript**, and **Vite** — engineered for high-refresh displays, multi-monitor setups, and low CPU/RAM overhead.

`Windows 10 / 11` · `Tauri v2` · `Rust Win32 / WinRT` · `React 19 + TypeScript` · `EN / ID / JA / KO` · `AGPL-3.0`

[Highlights](#highlights) · [Core Modules](#core-modules) · [Settings App](#6-tab-split-inspector-settings) · [Performance](#performance--native-architecture) · [Development](#development)

</div>

---

## Highlights

| Module | What It Brings to Windows |
| :--- | :--- |
| **Multi-Monitor Top Bar** | Per-monitor Win32 AppBar with Active App logo, 1:1 album-art Music Bar, Smart Window Controls (`— □ ×`), Focus Timer, Quick Notes, Custom System Tray, and Control Center |
| **Floating Auto-Hide Dock** | **Smart Dodge**, **Hover Edge**, and **Always Visible** modes, live magnification, drag reorder, window hover previews, and default app launchers |
| **Native Genie Engine** | Smooth Win32 Genie minimize/restore animation synced automatically to your monitor's native refresh rate (**Auto Hz** or custom **60–240 FPS**) |
| **Two-Column Start Menu** | Instant `Win`-key Start Menu using a PowerToys-style Win32 hook (preserving `Win+Shift+S`, `Win+D`, `Win+Tab`, `Win+L`) with HD native Windows app icons |
| **Interactive Display Control** | Clickable multi-monitor layout map with live **Refresh Rate (Hz)** switching, **Orientation**, **Monitor Identify** overlay, **Brightness**, and **Animation FPS** |
| **Built-In Productivity** | Global **Spotlight** launcher, **Per-App Volume Mixer** (WASAPI), **Moodboard & Kanban Canvas**, **RAM Cleaner**, and **Kana Pop** Japanese study desk |

---

## Core Modules

### Top Bar & Control Center
- **Active App & Hybrid Title Bar Merge** — Displays the active application icon and title, merges maximized classic Win32 title bars cleanly into the Top Bar, supports **Hide Custom Title Bars** for apps like Gemini and After Effects, and provides monochrome Windows controls (`— □ ×`) on the right.
- **1:1 Album-Art Music Bar** — Dead-centered Windows GSMTC Now Playing pill with cached **1:1 album cover art**, interactive playback popover (`Prev / Play-Pause / Next`), and live track timeline.
- **Global Spotlight Launcher** — Triggered anywhere via a customizable Win32 global hotkey (default `Alt + Space`) with Start Menu app search, quick math (`= 24 * 18`), and full keyboard navigation.
- **Per-App Volume Mixer & Audio Output** — Native WASAPI `IAudioSessionManager2` per-app sliders, mute toggles, and live output device switching.
- **Focus Mini Pill & Quick Notes** — Built-in Pomodoro, Timer, Stopwatch, offline Web Audio ambient sounds (Rain, Ocean, Fireplace, Cafe, White Noise), and multi-tab Quick Notes.
- **System Monitor & Custom Tray** — On-demand CPU, RAM, top memory processes, local drives, battery remaining, 5-column Windows 11 tray grid (`^`), and interactive calendar.

### Floating Auto-Hide Dock & Start Menu
- **Trigger Modes & Custom Timing** — Choose between **Smart Dodge** (hides when a window overlaps), **Hover Edge**, or **Always Visible**, with adjustable **Hide Delay** (`150–1500 ms`).
- **Dynamic Taskbar Sync & Multi-Monitor Accuracy** — Syncs pinned shortcuts and running Win32/UWP windows with crisp 64×64 icons (`IShellItemImageFactory`), wave magnification, drag-to-reorder, hover window previews, and exact monitor-aware minimize/restore across asymmetric multi-monitor layouts.
- **Standalone Start Menu** — Pinned apps, recently added items, A–Z searchable app list with native icons, quick folder shortcuts, and Power Menu (Lock, Sleep, Restart, Shutdown, Quit Pavilion).
- **Crash-Safe Taskbar Replacement** — Hard-locks the native Windows taskbar while running and includes a lightweight watchdog process that guarantees the native taskbar and any merged title bars are restored cleanly on exit or crash.

### Moodboard & Kana Pop
- **Moodboard & Visual Workspace** — Standalone freeform canvas organized by **Spaces**, **Boards**, and **Templates** (Blank, Kanban, Flowchart, Personas, Custom). Includes Sticky Notes, Text, Compressed Images, native **Link & YouTube Previews**, Shapes, Frames, embedded **Kanban Boards**, Color Swatches, Arrow Connectors, Freehand Pen, Snap-to-Grid, Minimap, and JSON/PNG export.
- **Kana Pop (`あ`)** — Standalone Japanese Study Desk & always-on-top Quiz Popup covering **Hiragana**, **Katakana**, **JLPT Kanji**, and **Mixed Review** with daily goals (`10–50/day`), spaced-repetition mastery tracking, interactive reference charts, and automatic fullscreen pause.

---

## 6-Tab Split-Inspector Settings

Standalone settings window with live **Sidebar Search**, **Live Desktop Preview**, and **4-language UI** (`English`, `Bahasa Indonesia`, `日本語`, `한국어`):

| Tab | Controls Included |
| :--- | :--- |
| **General** | Language, Auto-Hide Dock, Win-key Start Menu hook, Genie Effect toggle, Launch at Windows Login |
| **Dock** | **Live Interactive Dock Preview**, Trigger Mode cards (**Smart Dodge / Hover Edge / Always Visible**), **Hide Delay** (`150–1500 ms`), **Icon Size** (`28–56 px`), **Magnification** & **Max Zoom** (`40–76 px`), and **Default Dock Apps** (Browser, File Manager, Terminal, Music, Editor) |
| **Appearance** | 1-click presets (**Frost Glass**, **Midnight OLED**, **Nordic Slate**, **Paper Light**), Theme (`Dark / Glass / Light`), Accent Picker + **Match Windows Accent**, Opacity & Blur sliders, Top Bar Scale, Dock Style, Clock/Date/Network/Widget visibility toggles, Reduce Motion |
| **Display** | **Clickable Multi-Monitor Layout Map**, native **Identify** monitor overlay, live per-monitor **Refresh Rate (Hz)** switcher, **Orientation** switcher, **Screen Brightness**, **Animation FPS** (`Auto Monitor Hz`, `60`, `120`, `144`, `165`, `240`), **Follow Cursor Monitor**, and Night Light / HDR shortcuts |
| **Shortcuts** | Live-reloading Spotlight hotkey (`Alt + Space`, `Ctrl + Space`, `Ctrl + Alt + Space`, or `Off`) and quick reference |
| **System** | Diagnostics, **Trim RAM Now**, **Hide Custom Title Bars** offset & app list, Title Bar Merge Exclusions, Native Taskbar toggle, Genie Speed, Daily/JSON Backup & Restore, Restart Pavilion |

---

## Performance & Native Architecture

- **Event-Driven Win32 Core** — Uses `SetWinEventHook` + `Condvar` for ~0 ms foreground/window updates while keeping idle polling minimal, plus native `wlanapi.dll` Wi-Fi queries with zero `netsh.exe` process spawns.
- **High-Hz Responsiveness, Low Idle CPU** — Dock cursor watcher runs at `8 ms` (~120 Hz) only while actively hovering the Dock/edge, dropping to `220 ms` when idle and `280 ms` in fullscreen.
- **GPU-Composited Micro-Interactions** — CSS `contain: layout style` isolates Top Bar, Dock, Popovers, and Settings scroll containers to prevent full-page reflows, using GPU-only `transform` and `opacity` spring curves (`cubic-bezier(0.22, 1, 0.36, 1)`).
- **Lean Memory Footprint** — `React.memo` isolated widgets, minute-aligned clock ticks when seconds are off, per-track cached SMTC album thumbnails, 64 MB WebView2 JS heap cap, and on-demand Rust working-set RAM trimming.
- **Optimized Release Binary** — Compiled with `opt-level = 3`, `lto = "fat"`, `codegen-units = 1`, `panic = "abort"`, and `strip = true`.

<details>
<summary><strong>Entry Points & Project Structure</strong></summary>

### Entry Points
| Entry | Purpose |
| :--- | :--- |
| `index.html` (`src/preview.tsx`) | Browser design preview with mock data |
| `pages/topbar.html` (`src/windows/topbar.tsx`) | Transparent overlay: Top Bar & popovers |
| `pages/dock.html` (`src/windows/dock.tsx`) | Transparent overlay: Floating Dock |
| `pages/start-menu.html` (`src/windows/start-menu.tsx`) | Standalone Two-Column Start Menu |
| `pages/settings.html` (`src/windows/settings.tsx`) | Standalone 6-Tab Pavilion Settings |
| `pages/moodboard.html` (`src/windows/moodboard.tsx`) | Moodboard & Visual Workspace |
| `pages/japanese.html` (`src/windows/japanese.tsx`) | Kana Pop Study Desk & Reference Chart |
| `pages/japanese-quiz.html` (`src/windows/japanese-quiz.tsx`) | Kana Pop always-on-top Quiz Popup |

### Directory Tree
```text
├── pages/                  # Multi-window HTML entry points
├── src/
│   ├── components/
│   │   ├── topbar/         # TopBar.tsx, TopBarWidgets.tsx
│   │   ├── dock/           # Dock.tsx, DockIcons.tsx
│   │   ├── startmenu/      # StartMenuWindow.tsx
│   │   ├── settings/       # SettingsWindow.tsx
│   │   ├── moodboard/      # MoodboardWindow.tsx, MoodboardHome.tsx, KanbanWidget.tsx, ...
│   │   └── japanese/       # JapaneseWindow.tsx, JapaneseQuizPopup.tsx
│   ├── data/               # japaneseData.ts
│   ├── hooks/              # useClock.ts, useFocusTimer.ts, useSystem.ts
│   ├── i18n/               # translations.ts, japaneseI18n.ts, moodboardI18n.ts
│   ├── styles/             # tokens.css, shell.css, preview.css, dock-window.css, startmenu.css, moodboard.css
│   ├── utils/              # ambientAudio.ts
│   └── windows/            # Tauri window bootstrap entries
└── src-tauri/
    └── src/
        ├── lib.rs              # Tauri commands, Display control, SetWinEventHook + Condvar monitor
        ├── shell.rs            # AppBar, taskbar hard-lock, watchdog, Smart Dodge, PowerToys Win hook
        ├── taskbar.rs          # Dynamic taskbar sync, native icons, titlebar merge & custom tuck
        ├── genie.rs            # Native Win32 Auto-Hz / 60–240 FPS Genie minimize & restore engine
        ├── tray.rs             # On-demand Windows 11 Custom System Tray backend
        ├── media.rs            # Windows GSMTC Now Playing, cached 1:1 album art & media controls
        ├── moodboard.rs        # Moodboard persistence & native link/YouTube preview fetcher
        └── system_status.rs    # WASAPI mixer, wlanapi Wi-Fi, disks, battery, brightness, DWM accent, RAM trim
```

</details>

---

## Development

### Prerequisites
- **Windows 10 / 11**
- **Node.js** (v20+)
- **Rust** (MSVC toolchain) & **Visual Studio C++ Build Tools**
- **WebView2 Runtime** (pre-installed on Windows 11)

### Commands

```bash
# Install dependencies
npm install

# UI preview in a regular browser
npm run dev

# Run native overlay shell in dev mode
npm run app:dev

# Build production portable .exe + installer
npm run app:build
```

**Build outputs:**
- Portable executable: `src-tauri/target/release/pavilion-space.exe`
- Installer (`.exe` / `.msi`): `src-tauri/target/release/bundle/`

**Optional environment flags:** `PAVILION_KEEP_TASKBAR=1` (keep native Windows taskbar visible), `PAVILION_DOCK_AUTOHIDE=0` (disable dock auto-hide).

---

## License

Licensed under **AGPL-3.0** — see [LICENSE](LICENSE) for details.
