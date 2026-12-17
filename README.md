# Pavilion Space

Custom desktop shell for Windows — a macOS-inspired **top bar** and **floating dock**, built with Tauri v2 + React + TypeScript.

## Status

Milestone 1 (prototype running as a real Windows shell overlay):

- Top bar: power button (quit with confirmation, restores the Windows taskbar), active window title, global menu (`File / Edit / View / Apps`), status cluster (recording dot, live network speed + total usage, mic, Wi-Fi, volume, battery, date, time).
- Dock: floating black pill with 12 rounded-square app icons, hover lift + tooltip, running indicator dot, click bounce.
- Native Windows taskbar replaced by default: hidden while Pavilion Space runs and restored on exit (including crash / dev restart via a tiny watchdog process).
- Work area reserved through the Win32 **AppBar** API (`ABE_TOP` 30 px, `ABE_BOTTOM` 64 px = visible dock pill + bottom margin) so maximized windows fill the screen right down to the top of the dock.
- Dock items launch real Windows apps / URIs and show a running dot based on live processes.
- Real data via Tauri commands (Rust):
  - `network_stats` — live download/upload speed and total bytes using `sysinfo`.
  - `active_window` — foreground window title using Win32 `GetForegroundWindow`.
  - `running_apps` — which dock apps are currently running.
  - `launch_dock_app` — launch the app / system action behind a dock item (also `Win+D` for Show Desktop).
  - `quit_app` — confirmation dialog + clean exit.
- Clock & date are live in the UI.

### Dock → Windows mapping

| Dock item | Action |
| --- | --- |
| Browser | Open `https://www.google.com/` in the default browser |
| Calendar | `outlookcal:` (fallbacks: Calendar / new Outlook) |
| Files | `explorer.exe` |
| Store | `ms-windows-store:` |
| Notes | `notepad.exe` |
| Tasks | Microsoft To Do via `shell:AppsFolder` (fallback `ms-todo:`) |
| Terminal | Windows Terminal `wt.exe` (fallback PowerShell) |
| Settings | `ms-settings:` |
| Chat | WhatsApp `whatsapp:` (fallback Start app) |
| Games | Steam `steam:` (fallback Xbox app) |
| Show Desktop | `Win+D` |
| Trash | `explorer.exe shell:RecycleBinFolder` |

Set `PAVILION_KEEP_TASKBAR=1` when starting the app to keep the native taskbar visible (dock then sits above it and no AppBar is registered).

## Screens / entry points

| Entry | Purpose |
| --- | --- |
| `index.html` (`src/preview.tsx`) | Browser design preview (reference canvas + top bar + dock) |
| `topbar.html` (`src/windows/topbar.tsx`) | Transparent overlay window: top bar |
| `dock.html` (`src/windows/dock.tsx`) | Transparent overlay window: dock |

In the browser preview the Tauri API is not available, so the UI falls back to reference values (`15.9 KB/s Σ 3.59 GB`, title `Nautilus`).

## Development

```bash
npm install

# Design preview in a normal browser (http://localhost:1420)
npm run dev

# Run as real overlay windows on Windows (Tauri)
npm run app:dev

# Production build
npm run build
npm run app:build
```

Requirements for the Tauri app: Rust (MSVC toolchain), Visual Studio C++ Build Tools, WebView2 runtime (pre-installed on Windows 11).

## How the overlay works

`src-tauri/src/lib.rs` creates two borderless, transparent, always-on-top windows at startup; `src-tauri/src/shell.rs` contains the Win32 integration:

- `topbar` — full monitor width, `30` logical px tall (exact physical pixels), at the top edge.
- `dock` — `600×104` logical px window, centered horizontally, `8` logical px above the bottom edge. Only the `56px` visible pill (plus margin → `64px`) is reserved in the work area; the transparent headroom above the pill is click-through so maximized apps extend down to the pill and stay clickable.
- The native taskbar (`Shell_TrayWnd` / `Shell_SecondaryTrayWnd`) is hidden while running; the work area is reserved with two AppBars on the overlay HWNDs. A watcher thread keeps the overlays pinned to their exact rectangles (Windows clamps topmost windows when the work area changes) and re-hides the taskbar if Explorer brings it back.
- On normal exit the AppBars are removed and the taskbar is shown again. A watchdog copy of the executable waits for the main process (even if killed abruptly) and restores the taskbar.

## Roadmap

- [x] Design tokens + top bar & dock UI from reference
- [x] Browser preview page
- [x] Tauri transparent overlay windows
- [x] Live clock, network stats, active window title
- [x] Wire dock icons to launch/focus real apps (+ running indicators)
- [x] Hide native taskbar / AppBar reservation + DPI handling
- [ ] Click-through transparent areas outside the dock pill
- [ ] Hover/active menu behavior for top bar
- [ ] Multi-monitor support
- [ ] Settings window, theme JSON/CSS, widgets
- [ ] Installer / MSIX packaging & code signing

## Design reference

- Top bar: `30px` black bar, white Inter SemiBold text. Left: power `13px`, app name bold, menus. Right: green `7px` dot, `ArrowDownUp` + speed + `Σ` total, orange mic, Wi-Fi, volume, battery, `MMM d`, `h:mm AM`.
- Dock: black pill `radius 18px`, `40px` icons, `10px` radius, `6px` gap, centered at bottom. Running indicator: `4px` white dot below icon.
- Palette: pink `#ff8ac7`, cyan `#55c6f6`, yellow `#ffe34d`, ink `#1b3a5b`.

## License

AGPL-3.0 — see [LICENSE](LICENSE).
