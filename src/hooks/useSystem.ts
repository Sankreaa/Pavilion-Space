import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import type { PavilionLang } from "../i18n/translations";
import { useEffect, useState } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";

export interface NetworkStats {
  downBps: number;
  upBps: number;
  totalBytes: number;
}

interface RawNetworkStats {
  down_bps: number;
  up_bps: number;
  total_bytes: number;
}

export interface SystemStatus {
  volumePercent: number;
  muted: boolean;
  micMuted: boolean;
  batteryPercent: number | null;
  batteryCharging: boolean;
  wifiSsid: string | null;
  wifiSignal: number | null;
}

interface RawSystemStatus {
  volume_percent: number;
  muted: boolean;
  mic_muted?: boolean;
  battery_percent: number | null;
  battery_charging: boolean;
  wifi_ssid: string | null;
  wifi_signal: number | null;
}

export interface MediaInfo {
  title: string;
  artist: string;
  playing: boolean;
  position_secs?: number | null;
  duration_secs?: number | null;
  thumbnail?: string | null;
}

export type MediaAction = "play_pause" | "next" | "prev";

export interface ProcessMemInfo {
  name: string;
  memoryBytes: number;
}

export interface DiskUsageInfo {
  mount: string;
  usedBytes: number;
  totalBytes: number;
}

export interface SystemMonitorStats {
  cpuPercent: number;
  memUsedBytes: number;
  memTotalBytes: number;
  topProcesses: ProcessMemInfo[];
  disks: DiskUsageInfo[];
  batteryLifeSecs: number | null;
}

interface RawProcessMemInfo {
  name: string;
  memory_bytes: number;
}

interface RawDiskUsageInfo {
  mount: string;
  used_bytes: number;
  total_bytes: number;
}

interface RawSystemMonitorStats {
  cpu_percent: number;
  mem_used_bytes: number;
  mem_total_bytes: number;
  top_processes: RawProcessMemInfo[];
  disks?: RawDiskUsageInfo[];
  battery_life_secs?: number | null;
}

export interface SpotlightApp {
  name: string;
  path: string;
  category: string;
}

export interface TrayItem {
  id: string;
  label: string;
  exePath: string;
  pid: number;
  icon: string | null;
}

export interface WindowEntry {
  hwnd: number;
  title: string;
  minimized: boolean;
}

export interface TaskbarItem {
  id: string;
  label: string;
  target: string;
  iconDataUrl: string | null;
  running: boolean;
  minimized: boolean;
  pinned: boolean;
  hwnd: number | null;
  windows: WindowEntry[];
}

interface RawTaskbarItem {
  id: string;
  label: string;
  target: string;
  icon_data_url: string | null;
  running: boolean;
  minimized: boolean;
  pinned: boolean;
  hwnd: number | null;
  windows?: WindowEntry[];
}

export type DockAction = "minimized" | "restored" | "focused" | "launched";

const PREVIEW_STATS: NetworkStats = {
  downBps: 15.9 * 1024,
  upBps: 0,
  totalBytes: 3.59 * 1024 ** 3,
};

const PREVIEW_STATUS: SystemStatus = {
  volumePercent: 72,
  muted: false,
  micMuted: false,
  batteryPercent: 100,
  batteryCharging: false,
  wifiSsid: "Pavilion Wi-Fi",
  wifiSignal: 92,
};

const PREVIEW_MEDIA: MediaInfo = {
  title: "Midnight City",
  artist: "M83",
  playing: true,
};

const PREVIEW_MONITOR: SystemMonitorStats = {
  cpuPercent: 18.4,
  memUsedBytes: 9.2 * 1024 ** 3,
  memTotalBytes: 16 * 1024 ** 3,
  topProcesses: [
    { name: "chrome", memoryBytes: 2.1 * 1024 ** 3 },
    { name: "AfterFX", memoryBytes: 1.8 * 1024 ** 3 },
    { name: "Discord", memoryBytes: 640 * 1024 ** 2 },
  ],
  disks: [],
  batteryLifeSecs: null,
};

const PREVIEW_TITLE = "Nautilus";
const PREVIEW_RUNNING: ReadonlySet<string> = new Set(["chat"]);
const EMPTY_RUNNING: ReadonlySet<string> = new Set();

function mapNetworkStats(raw: RawNetworkStats): NetworkStats {
  return {
    downBps: raw.down_bps,
    upBps: raw.up_bps,
    totalBytes: raw.total_bytes,
  };
}

function mapSystemStatus(raw: RawSystemStatus): SystemStatus {
  return {
    volumePercent: raw.volume_percent,
    muted: raw.muted,
    micMuted: Boolean(raw.mic_muted),
    batteryPercent: raw.battery_percent,
    batteryCharging: raw.battery_charging,
    wifiSsid: raw.wifi_ssid,
    wifiSignal: raw.wifi_signal,
  };
}

function mapSystemMonitor(raw: RawSystemMonitorStats): SystemMonitorStats {
  return {
    cpuPercent: raw.cpu_percent,
    memUsedBytes: raw.mem_used_bytes,
    memTotalBytes: raw.mem_total_bytes,
    topProcesses: raw.top_processes.map((p) => ({
      name: p.name,
      memoryBytes: p.memory_bytes,
    })),
    disks: (raw.disks ?? []).map((d) => ({
      mount: d.mount,
      usedBytes: d.used_bytes,
      totalBytes: d.total_bytes,
    })),
    batteryLifeSecs: raw.battery_life_secs ?? null,
  };
}

function mapTaskbarItems(raw: RawTaskbarItem[]): TaskbarItem[] {
  return raw.map((item) => ({
    id: item.id,
    label: item.label,
    target: item.target,
    iconDataUrl: item.icon_data_url,
    running: item.running,
    minimized: item.minimized,
    pinned: item.pinned,
    hwnd: item.hwnd,
    windows: Array.isArray(item.windows) ? item.windows : [],
  }));
}

export function useNetworkStats(): NetworkStats {
  const [stats, setStats] = useState<NetworkStats>(PREVIEW_STATS);

  useEffect(() => {
    if (!isTauri()) return;

    let cancelled = false;
    let unlisten: UnlistenFn | null = null;

    void invoke<RawNetworkStats>("network_stats")
      .then((raw) => {
        if (!cancelled) setStats(mapNetworkStats(raw));
      })
      .catch(() => {});

    void listen<RawNetworkStats>("pavilion://network", (event) => {
      if (!cancelled) setStats(mapNetworkStats(event.payload));
    }).then((fn) => {
      if (cancelled) fn();
      else unlisten = fn;
    });

    return () => {
      cancelled = true;
      if (unlisten) unlisten();
    };
  }, []);

  return stats;
}

export function useSystemStatus(): SystemStatus {
  const [status, setStatus] = useState<SystemStatus>(PREVIEW_STATUS);

  useEffect(() => {
    if (!isTauri()) return;

    let cancelled = false;
    let unlisten: UnlistenFn | null = null;

    void invoke<RawSystemStatus>("get_system_status")
      .then((raw) => {
        if (!cancelled) setStatus(mapSystemStatus(raw));
      })
      .catch(() => {});

    void listen<RawSystemStatus>("pavilion://system-status", (event) => {
      if (!cancelled) setStatus(mapSystemStatus(event.payload));
    }).then((fn) => {
      if (cancelled) fn();
      else unlisten = fn;
    });

    return () => {
      cancelled = true;
      if (unlisten) unlisten();
    };
  }, []);

  return status;
}

export function useMediaInfo(): MediaInfo | null {
  const [media, setMedia] = useState<MediaInfo | null>(() => (isTauri() ? null : PREVIEW_MEDIA));

  useEffect(() => {
    if (!isTauri()) return;

    let cancelled = false;
    let unlisten: UnlistenFn | null = null;

    void invoke<MediaInfo | null>("get_media_info")
      .then((next) => {
        if (!cancelled) setMedia(next);
      })
      .catch(() => {});

    void listen<MediaInfo | null>("pavilion://media", (event) => {
      if (!cancelled) setMedia(event.payload);
    }).then((fn) => {
      if (cancelled) fn();
      else unlisten = fn;
    });

    return () => {
      cancelled = true;
      if (unlisten) unlisten();
    };
  }, []);

  return media;
}

export function sendMediaControl(action: MediaAction): void {
  if (!isTauri()) return;
  void invoke("media_control", { action }).catch(() => {});
}

export function useSystemMonitor(active: boolean): SystemMonitorStats | null {
  const [monitor, setMonitor] = useState<SystemMonitorStats | null>(() =>
    isTauri() ? null : PREVIEW_MONITOR,
  );

  useEffect(() => {
    if (!active || !isTauri()) return;

    let cancelled = false;
    const poll = () => {
      void invoke<RawSystemMonitorStats>("get_system_monitor")
        .then((raw) => {
          if (!cancelled) setMonitor(mapSystemMonitor(raw));
        })
        .catch(() => {});
    };

    poll();
    const timer = window.setInterval(poll, 2500);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [active]);

  return monitor;
}

export function toggleMute(): void {
  if (!isTauri()) return;
  void invoke("toggle_mute").catch(() => {});
}

let _volTimer: number | null = null;
let _volPending: number | null = null;
export function setVolume(percent: number): void {
  if (!isTauri()) return;
  _volPending = Math.max(0, Math.min(100, Math.round(percent)));
  if (_volTimer !== null) return;
  _volTimer = window.setTimeout(() => {
    _volTimer = null;
    if (_volPending !== null) {
      const val = _volPending;
      _volPending = null;
      void invoke("set_volume", { percent: val }).catch(() => {});
    }
  }, 35);
}

export function setTopbarExpanded(expanded: boolean): void {
  if (!isTauri()) return;
  void invoke("set_topbar_expanded", { expanded }).catch(() => {});
}

export function setDockMenuOpen(open: boolean): void {
  if (!isTauri()) return;
  void invoke("set_dock_menu_open", { open }).catch(() => {});
}

export async function getAutohideDock(): Promise<boolean> {
  if (!isTauri()) return true;
  try {
    return await invoke<boolean>("get_autohide_dock");
  } catch {
    return true;
  }
}

export async function setAutohideDock(enabled: boolean): Promise<boolean> {
  if (!isTauri()) return enabled;
  try {
    return await invoke<boolean>("set_autohide_dock", { enabled });
  } catch {
    return enabled;
  }
}

export async function getAutostart(): Promise<boolean> {
  if (!isTauri()) return false;
  try {
    return await invoke<boolean>("get_autostart");
  } catch {
    return false;
  }
}

export async function setAutostart(enabled: boolean): Promise<boolean> {
  if (!isTauri()) return enabled;
  try {
    return await invoke<boolean>("set_autostart", { enabled });
  } catch {
    return false;
  }
}

export function closeWindow(hwnd: number): void {
  if (!isTauri()) return;
  void invoke("close_window", { hwnd }).catch(() => {});
}

export function useActiveWindowTitle(): string {
  const [title, setTitle] = useState(PREVIEW_TITLE);

  useEffect(() => {
    if (!isTauri()) return;

    let cancelled = false;
    let unlisten: UnlistenFn | null = null;

    void invoke<string>("active_window")
      .then((next) => {
        if (!cancelled && next) setTitle(next);
      })
      .catch(() => {});

    void listen<string>("pavilion://active-window", (event) => {
      if (!cancelled && event.payload) setTitle(event.payload);
    }).then((fn) => {
      if (cancelled) fn();
      else unlisten = fn;
    });

    return () => {
      cancelled = true;
      if (unlisten) unlisten();
    };
  }, []);

  return title;
}

export function useActiveWindowIcon(): string | null {
  const [icon, setIcon] = useState<string | null>(null);

  useEffect(() => {
    if (!isTauri()) return;

    let cancelled = false;
    let unlisten: UnlistenFn | null = null;

    void invoke<string | null>("active_window_icon")
      .then((next) => {
        if (!cancelled) setIcon(next ?? null);
      })
      .catch(() => {});

    void listen<string | null>("pavilion://active-window-icon", (event) => {
      if (!cancelled) setIcon(event.payload ?? null);
    }).then((fn) => {
      if (cancelled) fn();
      else unlisten = fn;
    });

    return () => {
      cancelled = true;
      if (unlisten) unlisten();
    };
  }, []);

  return icon;
}

export function useDockVisible(): boolean {
  const [visible, setVisible] = useState<boolean>(() => !isTauri());

  useEffect(() => {
    if (!isTauri()) return;

    let cancelled = false;
    let unlisten: UnlistenFn | null = null;

    void invoke<boolean>("dock_visible")
      .then((next) => {
        if (!cancelled) setVisible(next);
      })
      .catch(() => {});

    void listen<boolean>("pavilion://dock-visibility", (event) => {
      if (!cancelled) setVisible(event.payload);
    }).then((fn) => {
      if (cancelled) fn();
      else unlisten = fn;
    });

    return () => {
      cancelled = true;
      if (unlisten) unlisten();
    };
  }, []);

  return visible;
}

export function useRunningDockApps(): ReadonlySet<string> {
  return isTauri() ? EMPTY_RUNNING : PREVIEW_RUNNING;
}

export function useTaskbarItems(): TaskbarItem[] | null {
  const [items, setItems] = useState<TaskbarItem[] | null>(null);

  useEffect(() => {
    if (!isTauri()) return;

    let cancelled = false;
    let unlisten: UnlistenFn | null = null;

    void invoke<RawTaskbarItem[]>("taskbar_items")
      .then((raw) => {
        if (!cancelled) setItems(mapTaskbarItems(raw));
      })
      .catch(() => {});

    void listen<RawTaskbarItem[]>("pavilion://taskbar", (event) => {
      if (!cancelled) setItems(mapTaskbarItems(event.payload));
    }).then((fn) => {
      if (cancelled) fn();
      else unlisten = fn;
    });

    return () => {
      cancelled = true;
      if (unlisten) unlisten();
    };
  }, []);

  return items;
}

export async function activateTaskbarItem(
  target: string,
  hwnd: number | null,
  iconX?: number,
  iconY?: number,
): Promise<DockAction | null> {
  if (!isTauri()) return null;
  try {
    return await invoke<DockAction>("activate_taskbar_item", {
      target,
      hwnd,
      iconX: iconX ?? null,
      iconY: iconY ?? null,
    });
  } catch (error) {
    console.warn(`Pavilion: could not activate "${target}"`, error);
    return null;
  }
}

export function launchDockApp(id: string): void {
  if (!isTauri()) return;
  const defaults = readPavilionPrefs().defaultApps;
  const customMap: Record<string, string | undefined> = {
    browser: defaults?.browser,
    files: defaults?.files,
    terminal: defaults?.terminal,
    music: defaults?.music,
    notes: defaults?.editor,
    editor: defaults?.editor,
  };
  const custom = customMap[id]?.trim();
  if (custom) {
    void invoke("launch_file_path", { path: custom }).catch(() => {
      void invoke("launch_dock_app", { id }).catch(() => {});
    });
    return;
  }
  void invoke("launch_dock_app", { id }).catch((error) => {
    console.warn(`Pavilion: could not launch dock app "${id}"`, error);
  });
}

export async function getTrayItems(): Promise<TrayItem[]> {
  if (!isTauri()) {
    return [
      { id: "preview-1", label: "Steam", exePath: "", pid: 101, icon: null },
      { id: "preview-2", label: "Google Drive", exePath: "", pid: 102, icon: null },
      { id: "preview-3", label: "Adobe Creative Cloud", exePath: "", pid: 103, icon: null },
    ];
  }
  try {
    return await invoke<TrayItem[]>("get_tray_items");
  } catch {
    return [];
  }
}

export async function activateTrayItem(pid: number, exePath: string): Promise<void> {
  if (!isTauri()) return;
  try {
    await invoke("activate_tray_item", { pid, exePath });
  } catch {
    // ignore
  }
}

export async function quitTrayItem(pid: number): Promise<boolean> {
  if (!isTauri()) return false;
  try {
    await invoke("quit_tray_item", { pid });
    return true;
  } catch {
    return false;
  }
}

export function openNativeTray(): void {
  if (!isTauri()) return;
  void invoke("open_native_tray").catch(() => {});
}

export function toggleMicMute(): void {
  if (!isTauri()) return;
  void invoke("toggle_mic_mute").catch(() => {});
}

export async function getBrightness(): Promise<number | null> {
  if (!isTauri()) return 78;
  try {
    return await invoke<number | null>("get_brightness");
  } catch {
    return null;
  }
}

let _brightTimer: number | null = null;
export async function getSystemStatus(): Promise<SystemStatus | null> {
  try {
    return await invoke<SystemStatus>("get_system_status");
  } catch {
    return null;
  }
}

export function setBrightness(percent: number): void {
  if (!isTauri()) return;
  const val = Math.max(0, Math.min(100, Math.round(percent)));
  if (_brightTimer !== null) window.clearTimeout(_brightTimer);
  _brightTimer = window.setTimeout(() => {
    _brightTimer = null;
    void invoke("set_brightness", { percent: val }).catch(() => {});
  }, 120);
}

export function openNotifications(): void {
  if (!isTauri()) return;
  void invoke("open_notifications").catch(() => {});
}

export function openClipboardHistory(): void {
  if (!isTauri()) return;
  void invoke("open_clipboard_history").catch(() => {});
}

export function snapActiveWindow(mode: "left" | "right" | "center" | "maximize"): void {
  if (!isTauri()) return;
  void invoke("snap_active_window", { mode }).catch(() => {});
}

export async function searchSpotlightApps(query: string): Promise<SpotlightApp[]> {
  if (!isTauri()) {
    const mock: SpotlightApp[] = [
      { name: "Visual Studio Code", path: "", category: "App" },
      { name: "Google Chrome", path: "", category: "App" },
      { name: "Windows Terminal", path: "", category: "App" },
      { name: "File Explorer", path: "", category: "App" },
    ];
    const q = query.trim().toLowerCase();
    return q ? mock.filter((m) => m.name.toLowerCase().includes(q)) : mock;
  }
  try {
    return await invoke<SpotlightApp[]>("spotlight_apps", { query });
  } catch {
    return [];
  }
}

export function launchFilePath(path: string): void {
  if (!isTauri() || !path) return;
  void invoke("launch_path", { path }).catch(() => {});
}


export type DockIconSize = "compact" | "normal" | "large";
export type PavilionTheme = "dark" | "glass" | "light";
export type DockStyle = "rounded" | "pill" | "minimal";

export type SpotlightHotkeyCombo = "alt+space" | "ctrl+space" | "ctrl+alt+space" | "off";
export type TopbarScale = "compact" | "normal" | "large";

export type DockTriggerMode = "hover" | "dodge" | "always";

export interface DockDefaultApps {
  browser: string;
  files: string;
  terminal: string;
  music: string;
  editor: string;
}

export interface PavilionPrefs {
  language: PavilionLang;
  dockMagnification: boolean;
  dockSize: DockIconSize;
  genieEnabled: boolean;
  theme: PavilionTheme;
  accent: string;
  opacity: number;
  dockStyle: DockStyle;
  clock24h: boolean;
  showDate: boolean;
  showNetworkSpeed: boolean;
  reduceMotion: boolean;
  genieDurationMs: 280 | 410 | 550;
  dockShowDelayMs: 0 | 150;
  dockFollowCursor: boolean;
  interceptWinKey: boolean;
  backupDir: string;
  autoBackupDaily: boolean;
  lastBackupAt: number;
  showNowPlaying: boolean;
  mergeTitlebar: boolean;
  autohideTopbarTabbed: boolean;
  spotlightHotkey: SpotlightHotkeyCombo;
  showFocusPill: boolean;
  showKanaPop: boolean;
  showWorkspacePill: boolean;
  showWindowControls: boolean;
  showActiveApp: boolean;
  showQuickNote: boolean;
  titlebarExcludedApps: string[];
  customTitlebarTuckEnabled: boolean;
  customTitlebarTuckApps: string[];
  customTitlebarTuckHeight: number;
  blurPx: number;
  topbarScale: TopbarScale;
  clockSeconds: boolean;
  showWeekday: boolean;
  dockTriggerMode: DockTriggerMode;
  dockHideDelayMs: number;
  dockIconPx: number;
  dockMaxZoomPx: number;
  defaultApps: DockDefaultApps;
  animationFps: number;
}

export const PAVILION_ACCENTS = [
  { id: "green", label: "Hijau", value: "#34c759" },
  { id: "blue", label: "Biru", value: "#0a84ff" },
  { id: "purple", label: "Ungu", value: "#bf5af2" },
  { id: "orange", label: "Oranye", value: "#ff9f0a" },
  { id: "pink", label: "Pink", value: "#ff375f" },
  { id: "mono", label: "Monokrom", value: "#d1d1d6" },
] as const;

export const DEFAULT_PAVILION_PREFS: PavilionPrefs = {
  language: "en",
  dockMagnification: true,
  dockSize: "normal",
  genieEnabled: true,
  theme: "dark",
  accent: "#34c759",
  opacity: 96,
  dockStyle: "rounded",
  clock24h: false,
  showDate: true,
  showNetworkSpeed: true,
  reduceMotion: false,
  genieDurationMs: 410,
  dockShowDelayMs: 0,
  dockFollowCursor: false,
  interceptWinKey: true,
  backupDir: "",
  autoBackupDaily: false,
  lastBackupAt: 0,
  showNowPlaying: true,
  mergeTitlebar: true,
  autohideTopbarTabbed: false,
  spotlightHotkey: "alt+space",
  showFocusPill: true,
  showKanaPop: true,
  showWorkspacePill: true,
  showWindowControls: true,
  showActiveApp: true,
  showQuickNote: true,
  titlebarExcludedApps: [],
  customTitlebarTuckEnabled: true,
  customTitlebarTuckApps: ["gemini", "afterfx"],
  customTitlebarTuckHeight: 38,
  blurPx: 22,
  topbarScale: "normal",
  clockSeconds: false,
  showWeekday: false,
  dockTriggerMode: "hover",
  dockHideDelayMs: 420,
  dockIconPx: 38,
  dockMaxZoomPx: 56,
  defaultApps: {
    browser: "",
    files: "",
    terminal: "",
    music: "",
    editor: "",
  },
  animationFps: 0,
};

const PREFS_KEY = "pavilion_prefs_v1";
const PREFS_EVENT = "pavilion-prefs-change";

export function applyPavilionAppearance(prefs: PavilionPrefs): void {
  const root = document.documentElement;
  root.dataset.theme = prefs.theme;
  root.dataset.dockStyle = prefs.dockStyle;
  root.dataset.reduceMotion = prefs.reduceMotion ? "true" : "false";
  const alpha = Math.max(0.65, Math.min(1, prefs.opacity / 100));
  root.style.setProperty("--pavilion-accent", prefs.accent);
  root.style.setProperty("--accent", prefs.accent);
  root.style.colorScheme = prefs.theme === "light" ? "light" : "dark";
  root.style.setProperty("--accent-green", prefs.accent);
  const blur = Math.max(0, Math.min(30, Math.round(prefs.blurPx)));
  root.dataset.topbarScale = prefs.topbarScale;
  root.style.setProperty("--pavilion-opacity", String(alpha));
  root.style.setProperty("--pavilion-blur", `${blur}px`);

  if (prefs.theme === "light") {
    root.style.setProperty("--bar-bg", `rgba(246, 246, 248, ${Math.min(0.98, alpha).toFixed(2)})`);
    root.style.setProperty("--bar-fg", "#141418");
    root.style.setProperty("--dock-bg", `rgba(244, 244, 248, ${Math.min(0.94, alpha).toFixed(2)})`);
    root.style.setProperty("--dock-border", "rgba(0, 0, 0, 0.12)");
    root.style.setProperty("--dock-tooltip-bg", "rgba(250, 250, 252, 0.96)");
  } else if (prefs.theme === "glass") {
    root.style.setProperty("--bar-bg", `rgba(16, 18, 24, ${Math.min(0.84, alpha * 0.82).toFixed(2)})`);
    root.style.setProperty("--bar-fg", "#ffffff");
    root.style.setProperty("--dock-bg", `rgba(18, 20, 28, ${Math.min(0.84, alpha * 0.80).toFixed(2)})`);
    root.style.setProperty("--dock-border", "rgba(255, 255, 255, 0.16)");
    root.style.setProperty("--dock-tooltip-bg", "rgba(18, 20, 28, 0.92)");
  } else {
    root.style.setProperty("--bar-bg", `rgba(0, 0, 0, ${alpha.toFixed(2)})`);
    root.style.setProperty("--bar-fg", "#ffffff");
    root.style.setProperty("--dock-bg", `rgba(9, 9, 11, ${alpha.toFixed(2)})`);
    root.style.setProperty("--dock-border", "rgba(255, 255, 255, 0.08)");
    root.style.setProperty("--dock-tooltip-bg", "rgba(16, 16, 20, 0.96)");
  }

  const radius =
    prefs.dockStyle === "pill" ? "999px" : prefs.dockStyle === "minimal" ? "9px" : "18px";
  root.style.setProperty("--dock-radius", radius);
}

export function readPavilionPrefs(): PavilionPrefs {
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PAVILION_PREFS;
    const parsed = JSON.parse(raw) as Partial<PavilionPrefs>;
    return {
      language:
        parsed.language === "en" || parsed.language === "id" || parsed.language === "ja" || parsed.language === "ko"
          ? parsed.language
          : DEFAULT_PAVILION_PREFS.language,
      dockMagnification:
        typeof parsed.dockMagnification === "boolean"
          ? parsed.dockMagnification
          : DEFAULT_PAVILION_PREFS.dockMagnification,
      dockSize:
        parsed.dockSize === "compact" || parsed.dockSize === "normal" || parsed.dockSize === "large"
          ? parsed.dockSize
          : DEFAULT_PAVILION_PREFS.dockSize,
      genieEnabled:
        typeof parsed.genieEnabled === "boolean"
          ? parsed.genieEnabled
          : DEFAULT_PAVILION_PREFS.genieEnabled,
      theme:
        parsed.theme === "dark" || parsed.theme === "glass" || parsed.theme === "light"
          ? parsed.theme
          : DEFAULT_PAVILION_PREFS.theme,
      accent:
        typeof parsed.accent === "string" && parsed.accent.startsWith("#")
          ? parsed.accent
          : DEFAULT_PAVILION_PREFS.accent,
      opacity:
        typeof parsed.opacity === "number" && Number.isFinite(parsed.opacity)
          ? Math.max(65, Math.min(100, Math.round(parsed.opacity)))
          : DEFAULT_PAVILION_PREFS.opacity,
      dockStyle:
        parsed.dockStyle === "rounded" || parsed.dockStyle === "pill" || parsed.dockStyle === "minimal"
          ? parsed.dockStyle
          : DEFAULT_PAVILION_PREFS.dockStyle,
      clock24h:
        typeof parsed.clock24h === "boolean"
          ? parsed.clock24h
          : DEFAULT_PAVILION_PREFS.clock24h,
      showDate:
        typeof parsed.showDate === "boolean"
          ? parsed.showDate
          : DEFAULT_PAVILION_PREFS.showDate,
      showNetworkSpeed:
        typeof parsed.showNetworkSpeed === "boolean"
          ? parsed.showNetworkSpeed
          : DEFAULT_PAVILION_PREFS.showNetworkSpeed,
      reduceMotion:
        typeof parsed.reduceMotion === "boolean"
          ? parsed.reduceMotion
          : DEFAULT_PAVILION_PREFS.reduceMotion,
      genieDurationMs:
        parsed.genieDurationMs === 280 || parsed.genieDurationMs === 410 || parsed.genieDurationMs === 550
          ? parsed.genieDurationMs
          : DEFAULT_PAVILION_PREFS.genieDurationMs,
      dockShowDelayMs:
        parsed.dockShowDelayMs === 0 || parsed.dockShowDelayMs === 150
          ? parsed.dockShowDelayMs
          : DEFAULT_PAVILION_PREFS.dockShowDelayMs,
      dockFollowCursor:
        typeof parsed.dockFollowCursor === "boolean"
          ? parsed.dockFollowCursor
          : DEFAULT_PAVILION_PREFS.dockFollowCursor,
      interceptWinKey:
        typeof parsed.interceptWinKey === "boolean"
          ? parsed.interceptWinKey
          : DEFAULT_PAVILION_PREFS.interceptWinKey,
      backupDir:
        typeof parsed.backupDir === "string"
          ? parsed.backupDir
          : DEFAULT_PAVILION_PREFS.backupDir,
      autoBackupDaily:
        typeof parsed.autoBackupDaily === "boolean"
          ? parsed.autoBackupDaily
          : DEFAULT_PAVILION_PREFS.autoBackupDaily,
      lastBackupAt:
        typeof parsed.lastBackupAt === "number" && Number.isFinite(parsed.lastBackupAt)
          ? parsed.lastBackupAt
          : DEFAULT_PAVILION_PREFS.lastBackupAt,
      showNowPlaying:
        typeof parsed.showNowPlaying === "boolean"
          ? parsed.showNowPlaying
          : DEFAULT_PAVILION_PREFS.showNowPlaying,
      mergeTitlebar:
        typeof parsed.mergeTitlebar === "boolean"
          ? parsed.mergeTitlebar
          : DEFAULT_PAVILION_PREFS.mergeTitlebar,
      autohideTopbarTabbed: (() => {
        const migKey = "pavilion.migrated.autohideTopbarTabbedOff.v1";
        try {
          if (!localStorage.getItem(migKey)) {
            localStorage.setItem(migKey, "1");
            if (parsed.autohideTopbarTabbed === true) {
              parsed.autohideTopbarTabbed = false;
              localStorage.setItem(PREFS_KEY, JSON.stringify(parsed));
            }
            return false;
          }
        } catch {
          // ignore storage errors
        }
        return typeof parsed.autohideTopbarTabbed === "boolean"
          ? parsed.autohideTopbarTabbed
          : DEFAULT_PAVILION_PREFS.autohideTopbarTabbed;
      })(),
      spotlightHotkey:
        parsed.spotlightHotkey === "alt+space" ||
        parsed.spotlightHotkey === "ctrl+space" ||
        parsed.spotlightHotkey === "ctrl+alt+space" ||
        parsed.spotlightHotkey === "off"
          ? parsed.spotlightHotkey
          : DEFAULT_PAVILION_PREFS.spotlightHotkey,
      showFocusPill:
        typeof parsed.showFocusPill === "boolean"
          ? parsed.showFocusPill
          : DEFAULT_PAVILION_PREFS.showFocusPill,
      showKanaPop:
        typeof parsed.showKanaPop === "boolean"
          ? parsed.showKanaPop
          : DEFAULT_PAVILION_PREFS.showKanaPop,
      showWorkspacePill:
        typeof parsed.showWorkspacePill === "boolean"
          ? parsed.showWorkspacePill
          : DEFAULT_PAVILION_PREFS.showWorkspacePill,
      showWindowControls:
        typeof parsed.showWindowControls === "boolean"
          ? parsed.showWindowControls
          : DEFAULT_PAVILION_PREFS.showWindowControls,
      showActiveApp:
        typeof parsed.showActiveApp === "boolean"
          ? parsed.showActiveApp
          : DEFAULT_PAVILION_PREFS.showActiveApp,
      showQuickNote:
        typeof parsed.showQuickNote === "boolean"
          ? parsed.showQuickNote
          : DEFAULT_PAVILION_PREFS.showQuickNote,
      titlebarExcludedApps: Array.isArray(parsed.titlebarExcludedApps)
        ? parsed.titlebarExcludedApps.filter((x): x is string => typeof x === "string" && x.trim().length > 0)
        : DEFAULT_PAVILION_PREFS.titlebarExcludedApps,
      customTitlebarTuckEnabled: typeof parsed.customTitlebarTuckEnabled === "boolean"
        ? parsed.customTitlebarTuckEnabled
        : DEFAULT_PAVILION_PREFS.customTitlebarTuckEnabled,
      customTitlebarTuckApps: Array.isArray(parsed.customTitlebarTuckApps)
        ? parsed.customTitlebarTuckApps.filter((x): x is string => typeof x === "string" && x.trim().length > 0)
        : DEFAULT_PAVILION_PREFS.customTitlebarTuckApps,
      customTitlebarTuckHeight: typeof parsed.customTitlebarTuckHeight === "number" && Number.isFinite(parsed.customTitlebarTuckHeight)
        ? Math.max(20, Math.min(72, Math.round(parsed.customTitlebarTuckHeight)))
        : DEFAULT_PAVILION_PREFS.customTitlebarTuckHeight,
      blurPx:
        typeof parsed.blurPx === "number" && Number.isFinite(parsed.blurPx)
          ? Math.max(0, Math.min(30, Math.round(parsed.blurPx)))
          : DEFAULT_PAVILION_PREFS.blurPx,
      topbarScale:
        parsed.topbarScale === "compact" || parsed.topbarScale === "normal" || parsed.topbarScale === "large"
          ? parsed.topbarScale
          : DEFAULT_PAVILION_PREFS.topbarScale,
      clockSeconds:
        typeof parsed.clockSeconds === "boolean"
          ? parsed.clockSeconds
          : DEFAULT_PAVILION_PREFS.clockSeconds,
      showWeekday:
        typeof parsed.showWeekday === "boolean"
          ? parsed.showWeekday
          : DEFAULT_PAVILION_PREFS.showWeekday,
      dockTriggerMode:
        parsed.dockTriggerMode === "hover" || parsed.dockTriggerMode === "dodge" || parsed.dockTriggerMode === "always"
          ? parsed.dockTriggerMode
          : DEFAULT_PAVILION_PREFS.dockTriggerMode,
      dockHideDelayMs:
        typeof parsed.dockHideDelayMs === "number" && Number.isFinite(parsed.dockHideDelayMs)
          ? Math.max(150, Math.min(1500, Math.round(parsed.dockHideDelayMs)))
          : DEFAULT_PAVILION_PREFS.dockHideDelayMs,
      dockIconPx:
        typeof parsed.dockIconPx === "number" && Number.isFinite(parsed.dockIconPx)
          ? Math.max(28, Math.min(56, Math.round(parsed.dockIconPx)))
          : DEFAULT_PAVILION_PREFS.dockIconPx,
      dockMaxZoomPx:
        typeof parsed.dockMaxZoomPx === "number" && Number.isFinite(parsed.dockMaxZoomPx)
          ? Math.max(40, Math.min(76, Math.round(parsed.dockMaxZoomPx)))
          : DEFAULT_PAVILION_PREFS.dockMaxZoomPx,
      defaultApps: {
        browser: typeof parsed.defaultApps?.browser === "string" ? parsed.defaultApps.browser : "",
        files: typeof parsed.defaultApps?.files === "string" ? parsed.defaultApps.files : "",
        terminal: typeof parsed.defaultApps?.terminal === "string" ? parsed.defaultApps.terminal : "",
        music: typeof parsed.defaultApps?.music === "string" ? parsed.defaultApps.music : "",
        editor: typeof parsed.defaultApps?.editor === "string" ? parsed.defaultApps.editor : "",
      },
      animationFps:
        typeof parsed.animationFps === "number" && Number.isFinite(parsed.animationFps)
          ? parsed.animationFps === 0
            ? 0
            : Math.max(30, Math.min(240, Math.round(parsed.animationFps)))
          : DEFAULT_PAVILION_PREFS.animationFps,
    };
  } catch {
    return DEFAULT_PAVILION_PREFS;
  }
}

export function writePavilionPrefs(next: PavilionPrefs): void {
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(PREFS_EVENT, { detail: next }));
  } catch {
    // ignore storage errors
  }
}

export function setGenieEnabled(enabled: boolean): void {
  if (!isTauri()) return;
  void invoke<boolean>("set_genie_enabled", { enabled }).catch(() => {});
}

export function setGenieDurationMs(ms: number): void {
  if (!isTauri()) return;
  void invoke<number>("set_genie_duration_ms", { ms }).catch(() => {});
}

export function setDockShowDelayMs(ms: number): void {
  if (!isTauri()) return;
  void invoke<number>("set_dock_show_delay_ms", { ms }).catch(() => {});
}

export function setDockHideDelayMs(ms: number): void {
  if (!isTauri()) return;
  void invoke<number>("set_dock_hide_delay_ms", { ms }).catch(() => {});
}

export function setAnimationFps(fps: number): void {
  const val = fps === 0 ? 0 : Math.max(30, Math.min(240, Math.round(fps)));
  void invoke("set_animation_fps", { fps: val }).catch(() => {});
}

export function setDockTriggerMode(mode: DockTriggerMode): void {
  if (!isTauri()) return;
  const code = mode === "dodge" ? 1 : mode === "always" ? 2 : 0;
  void invoke<number>("set_dock_trigger_mode", { mode: code }).catch(() => {});
}

export async function getTaskbarHidden(): Promise<boolean> {
  if (!isTauri()) return true;
  try {
    return await invoke<boolean>("get_taskbar_hidden");
  } catch {
    return true;
  }
}

export async function setTaskbarHidden(hidden: boolean): Promise<boolean> {
  if (!isTauri()) return hidden;
  try {
    return await invoke<boolean>("set_taskbar_hidden", { hidden });
  } catch {
    return hidden;
  }
}

export interface AudioOutputDevice {
  id: string;
  name: string;
  is_default: boolean;
}

export async function getAudioOutputs(): Promise<AudioOutputDevice[]> {
  if (!isTauri()) {
    return [
      { id: "spk", name: "Speakers (Realtek Audio)", is_default: true },
      { id: "hdp", name: "Headphones (USB Audio)", is_default: false },
    ];
  }
  try {
    return await invoke<AudioOutputDevice[]>("get_audio_outputs");
  } catch {
    return [];
  }
}

export async function setAudioOutput(deviceId: string): Promise<boolean> {
  if (!isTauri()) return true;
  try {
    await invoke("set_audio_output", { deviceId });
    return true;
  } catch {
    return false;
  }
}

export function openSettingsWindow(): void {
  if (!isTauri()) {
    window.open("/pages/settings.html", "_blank", "width=640,height=470");
    return;
  }
  void invoke("open_settings_window").catch(() => {});
}

export function restartPavilion(): void {
  if (!isTauri()) return;
  void invoke("restart_app").catch(() => {});
}

export function usePavilionPrefs(): [
  PavilionPrefs,
  (patch: Partial<PavilionPrefs>) => void,
  () => void,
] {
  const [prefs, setPrefs] = useState<PavilionPrefs>(() => readPavilionPrefs());

  useEffect(() => {
    applyPavilionAppearance(prefs);
  }, [prefs]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === PREFS_KEY) setPrefs(readPavilionPrefs());
    };
    const onLocal = (e: Event) => {
      const detail = (e as CustomEvent<PavilionPrefs>).detail;
      setPrefs(detail ?? readPavilionPrefs());
    };
    const onRefresh = () => setPrefs(readPavilionPrefs());
    window.addEventListener("storage", onStorage);
    window.addEventListener(PREFS_EVENT, onLocal);
    window.addEventListener("focus", onRefresh);
    document.addEventListener("visibilitychange", onRefresh);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(PREFS_EVENT, onLocal);
      window.removeEventListener("focus", onRefresh);
      document.removeEventListener("visibilitychange", onRefresh);
    };
  }, []);

  const update = (patch: Partial<PavilionPrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      writePavilionPrefs(next);
      if (typeof patch.genieEnabled === "boolean") {
        setGenieEnabled(patch.genieEnabled);
      }
      if (typeof patch.genieDurationMs === "number") {
        setGenieDurationMs(patch.genieDurationMs);
      }
      if (typeof patch.dockShowDelayMs === "number") {
        setDockShowDelayMs(patch.dockShowDelayMs);
      }
      if (typeof patch.dockHideDelayMs === "number") {
        setDockHideDelayMs(patch.dockHideDelayMs);
      }
      if (typeof patch.dockTriggerMode === "string") {
        setDockTriggerMode(patch.dockTriggerMode);
      }
      if (typeof patch.animationFps === "number") {
        setAnimationFps(patch.animationFps);
      }
      if (typeof patch.dockFollowCursor === "boolean") {
        setDockFollowCursor(patch.dockFollowCursor);
      }
      return next;
    });
  };

  const reset = () => {
    writePavilionPrefs(DEFAULT_PAVILION_PREFS);
    setPrefs(DEFAULT_PAVILION_PREFS);
    setGenieEnabled(DEFAULT_PAVILION_PREFS.genieEnabled);
    setGenieDurationMs(DEFAULT_PAVILION_PREFS.genieDurationMs);
    setDockShowDelayMs(DEFAULT_PAVILION_PREFS.dockShowDelayMs);
    setDockHideDelayMs(DEFAULT_PAVILION_PREFS.dockHideDelayMs);
    setDockTriggerMode(DEFAULT_PAVILION_PREFS.dockTriggerMode);
    setAnimationFps(DEFAULT_PAVILION_PREFS.animationFps);
    setDockFollowCursor(DEFAULT_PAVILION_PREFS.dockFollowCursor);
  };

  return [prefs, update, reset];
}

export function quitPavilion(): void {
  if (!isTauri()) return;
  const lang = readPavilionPrefs().language;
  void invoke("quit_app", { lang }).catch(() => {});
}

export function formatSpeed(bytesPerSecond: number): string {
  if (bytesPerSecond >= 1024 ** 2) {
    return `${(bytesPerSecond / 1024 ** 2).toFixed(1)} MB/s`;
  }
  if (bytesPerSecond >= 1024) {
    return `${(bytesPerSecond / 1024).toFixed(1)} KB/s`;
  }
  return `${Math.max(0, Math.round(bytesPerSecond))} B/s`;
}

export function formatBytes(bytes: number): string {
  if (bytes >= 1024 ** 3) {
    return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
  }
  if (bytes >= 1024 ** 2) {
    return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  }
  if (bytes >= 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${Math.max(0, Math.round(bytes))} B`;
}

export function openMoodboardWindow(): void {
  if (!isTauri()) return;
  void invoke("open_moodboard_window").catch(() => {});
}

export async function loadMoodboards(): Promise<string | null> {
  if (!isTauri()) return null;
  try {
    return await invoke<string | null>("load_moodboards");
  } catch {
    return null;
  }
}

export async function saveMoodboards(data: string): Promise<boolean> {
  if (!isTauri()) return false;
  try {
    await invoke("save_moodboards", { data });
    return true;
  } catch {
    return false;
  }
}

export function openJapaneseWindow(): void {
  if (!isTauri()) return;
  void invoke("open_japanese_window").catch(() => {});
}

export function openJapaneseQuizWindow(force = false, pauseFullscreen = true): void {
  if (!isTauri()) return;
  void invoke("open_japanese_quiz_window", { force, pauseFullscreen }).catch(() => {});
}

export function closeJapaneseQuizWindow(): void {
  if (!isTauri()) return;
  void invoke("close_japanese_quiz_window").catch(() => {});
}


export interface AppAudioSession {
  pid: number;
  name: string;
  volumePercent: number;
  muted: boolean;
}

interface RawAppAudioSession {
  pid: number;
  name: string;
  volume_percent: number;
  muted: boolean;
}

export async function listAppAudioSessions(): Promise<AppAudioSession[]> {
  if (!isTauri()) return [];
  try {
    const raw = await invoke<RawAppAudioSession[]>("list_app_audio_sessions");
    return raw.map((s) => ({
      pid: s.pid,
      name: s.name,
      volumePercent: s.volume_percent,
      muted: s.muted,
    }));
  } catch {
    return [];
  }
}

const _appVolTimers = new Map<number, number>();
const _appVolPending = new Map<number, number>();
export function setAppAudioVolume(pid: number, percent: number): void {
  if (!isTauri()) return;
  _appVolPending.set(pid, Math.max(0, Math.min(100, Math.round(percent))));
  if (_appVolTimers.has(pid)) return;
  const tid = window.setTimeout(() => {
    _appVolTimers.delete(pid);
    const val = _appVolPending.get(pid);
    _appVolPending.delete(pid);
    if (val !== undefined) {
      void invoke("set_app_audio_volume", { pid, percent: val }).catch(() => {});
    }
  }, 35);
  _appVolTimers.set(pid, tid);
}

export async function toggleAppAudioMute(pid: number): Promise<boolean> {
  if (!isTauri()) return false;
  try {
    return await invoke<boolean>("toggle_app_audio_mute", { pid });
  } catch {
    return false;
  }
}

export function trimMemoryNow(): void {
  if (!isTauri()) return;
  void invoke("trim_memory_now").catch(() => {});
}

export interface RamCleanResult {
  before_used_bytes: number;
  after_used_bytes: number;
  freed_bytes: number;
  processes_trimmed: number;
}

export async function cleanSystemRam(): Promise<RamCleanResult | null> {
  if (!isTauri()) return null;
  try {
    return await invoke<RamCleanResult>("clean_system_ram");
  } catch {
    return null;
  }
}

export type WorkspaceMode = "default" | "work" | "gaming" | "study";

export const WORKSPACE_MODE_KEY = "pavilion.workspaceMode";

function loadWorkspaceMode(): WorkspaceMode {
  try {
    const raw = localStorage.getItem(WORKSPACE_MODE_KEY);
    if (raw === "work" || raw === "gaming" || raw === "study") return raw;
  } catch {
    // ignore
  }
  return "default";
}

export function useWorkspaceMode(): [WorkspaceMode, (next: WorkspaceMode) => void] {
  const [mode, setModeState] = useState<WorkspaceMode>(() => loadWorkspaceMode());

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === WORKSPACE_MODE_KEY) setModeState(loadWorkspaceMode());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const setMode = (next: WorkspaceMode) => {
    setModeState(next);
    try {
      localStorage.setItem(WORKSPACE_MODE_KEY, next);
    } catch {
      // ignore
    }
  };

  return [mode, setMode];
}


export interface ActiveWindowState {
  hasWindow: boolean;
  maximized: boolean;
  merged: boolean;
}

interface RawActiveWindowState {
  has_window: boolean;
  maximized: boolean;
  merged?: boolean;
}

export function useActiveWindowState(): ActiveWindowState {
  const [state, setState] = useState<ActiveWindowState>({ hasWindow: false, maximized: false, merged: false });

  useEffect(() => {
    if (!isTauri()) return;
    let cancelled = false;
    let unlisten: UnlistenFn | null = null;
    void invoke<RawActiveWindowState>("active_window_state")
      .then((res) => {
        if (!cancelled && res) {
          setState({ hasWindow: res.has_window, maximized: res.maximized, merged: Boolean(res.merged) });
        }
      })
      .catch(() => {});
    void listen<RawActiveWindowState>("pavilion://active-window-state", (e) => {
      if (!cancelled) {
        setState({ hasWindow: e.payload.has_window, maximized: e.payload.maximized, merged: Boolean(e.payload.merged) });
      }
    }).then((fn) => {
      if (cancelled) fn();
      else unlisten = fn;
    });
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, []);

  return state;
}

export function controlActiveWindow(action: "minimize" | "maximize" | "close"): void {
  if (!isTauri()) return;
  void invoke("window_control_active", { action }).catch(() => {});
}

export function setMergeTitlebarEnabled(enabled: boolean): void {
  if (!isTauri()) return;
  void invoke("set_merge_titlebar_enabled", { enabled }).catch(() => {});
}

export function setAutohideTopbarTabbed(enabled: boolean): void {
  if (!isTauri()) return;
  void invoke("set_autohide_topbar_tabbed", { enabled }).catch(() => {});
}


export function useSpotlightHotkey(onTrigger: () => void): void {
  useEffect(() => {
    if (!isTauri()) return;
    let cancelled = false;
    let unlisten: UnlistenFn | null = null;
    void listen("pavilion://open-spotlight", () => {
      if (!cancelled) onTrigger();
    }).then((fn) => {
      if (cancelled) fn();
      else unlisten = fn;
    });
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, [onTrigger]);
}

export async function getWindowsAccentColor(): Promise<string | null> {
  if (!isTauri()) return null;
  try {
    return await invoke<string | null>("get_windows_accent_color");
  } catch {
    return null;
  }
}

export async function getAppVersion(): Promise<string> {
  if (!isTauri()) return "0.1.0";
  try {
    return await invoke<string>("get_app_version");
  } catch {
    return "0.1.0";
  }
}

export function openExternalUrl(url: string): void {
  if (!isTauri()) {
    window.open(url, "_blank", "noopener,noreferrer");
    return;
  }
  void invoke("open_external_url", { url }).catch(() => {});
}

export function setSpotlightHotkey(combo: SpotlightHotkeyCombo): void {
  if (!isTauri()) return;
  void invoke("set_spotlight_hotkey", { combo }).catch(() => {});
}

export function setCustomTitlebarTuckConfig(enabled: boolean, apps: string[], heightPx: number): void {
  if (!isTauri()) return;
  invoke("set_custom_titlebar_tuck_config", { enabled, apps, heightPx }).catch(() => {});
}

export function setTitlebarExcludedApps(apps: string[]): void {
  if (!isTauri()) return;
  void invoke("set_titlebar_excluded_apps", { apps }).catch(() => {});
}

export function isPrimaryTopbarWindow(): boolean {
  if (!isTauri()) return true;
  try {
    return getCurrentWebviewWindow().label === "topbar";
  } catch {
    return true;
  }
}


export interface MoodboardLinkPreview {
  url: string;
  title: string;
  site_name: string;
  image: string | null;
  favicon: string | null;
  is_youtube: boolean;
}

export async function fetchMoodboardLinkPreview(url: string): Promise<MoodboardLinkPreview | null> {
  try {
    return await invoke<MoodboardLinkPreview>("fetch_moodboard_link_preview", { url });
  } catch {
    return null;
  }
}


export async function fetchMoodboardImageDataUrl(url: string): Promise<string | null> {
  try {
    return await invoke<string>("fetch_moodboard_image_data_url", { url });
  } catch {
    return null;
  }
}

export async function getKeepAwake(): Promise<boolean> {
  if (!isTauri()) return false;
  try {
    return await invoke<boolean>("get_keep_awake");
  } catch {
    return false;
  }
}

export async function setKeepAwake(enabled: boolean): Promise<boolean> {
  if (!isTauri()) return enabled;
  try {
    return await invoke<boolean>("set_keep_awake", { enabled });
  } catch {
    return false;
  }
}


export function setDockFollowCursor(enabled: boolean): void {
  if (!isTauri()) return;
  void invoke("set_dock_follow_cursor", { enabled }).catch(() => {});
}

export async function exportPavilionBackup(dirPath: string): Promise<string> {
  if (!isTauri()) return "";
  const snapshot: Record<string, string> = {};
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (key && (key.startsWith("pavilion.") || key.startsWith("kana."))) {
        const val = window.localStorage.getItem(key);
        if (val !== null) snapshot[key] = val;
      }
    }
  } catch {
    // ignore storage errors
  }
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const timestampLabel = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
  return invoke<string>("export_pavilion_backup", {
    dirPath,
    timestampLabel,
    payloadJson: JSON.stringify(snapshot),
  });
}


export interface StartMenuApp {
  name: string;
  path: string;
  category: string;
}

export interface StartMenuRecentItem {
  name: string;
  path: string;
  kind: "doc" | "media" | string;
  modifiedSecs: number;
}

export interface StartMenuProfile {
  username: string;
  recent: StartMenuRecentItem[];
}

export function openStartMenuWindow(): void {
  if (!isTauri()) return;
  void invoke("open_start_menu_window").catch(() => {});
}

export function hideStartMenuWindow(): void {
  if (!isTauri()) return;
  void invoke("hide_start_menu_window").catch(() => {});
}

export async function getStartMenuApps(): Promise<StartMenuApp[]> {
  if (!isTauri()) return [];
  return invoke<StartMenuApp[]>("get_start_menu_apps").catch(() => []);
}

export async function getStartMenuProfile(): Promise<StartMenuProfile> {
  if (!isTauri()) return { username: "User", recent: [] };
  return invoke<StartMenuProfile>("get_start_menu_profile").catch(() => ({
    username: "User",
    recent: [],
  }));
}

export async function getPathIcons(paths: string[]): Promise<Record<string, string | null>> {
  if (!isTauri() || paths.length === 0) return {};
  return invoke<Record<string, string | null>>("get_path_icons", { paths }).catch(() => ({}));
}

export interface DisplayInfo {
  id: number;
  name: string;
  width: number;
  height: number;
  x: number;
  y: number;
  scaleFactor: number;
  isPrimary: boolean;
  refreshHz?: number;
  availableHz?: number[];
  orientation?: number;
}

export async function setDisplayRefreshRate(deviceName: string, hz: number): Promise<boolean> {
  try {
    await invoke("set_display_refresh_rate", { deviceName, hz });
    return true;
  } catch {
    return false;
  }
}

export async function setDisplayOrientation(deviceName: string, orientation: number): Promise<boolean> {
  try {
    await invoke("set_display_orientation", { deviceName, orientation });
    return true;
  } catch {
    return false;
  }
}

export async function identifyDisplays(): Promise<void> {
  try {
    await invoke("identify_displays");
  } catch {}
}

export async function getDisplays(): Promise<DisplayInfo[]> {
  if (!isTauri()) {
    return [
      {
        id: 1,
        name: "Display 1",
        width: window.screen.width,
        height: window.screen.height,
        x: 0,
        y: 0,
        scaleFactor: window.devicePixelRatio || 1,
        isPrimary: true,
      },
    ];
  }
  return invoke<DisplayInfo[]>("get_displays").catch(() => []);
}

export function openUserFolder(kind: "documents" | "pictures" | "downloads" | "home"): void {
  if (!isTauri()) return;
  void invoke("open_user_folder", { kind }).catch(() => {});
}

export function triggerPowerAction(action: "lock" | "sleep" | "restart" | "shutdown"): void {
  if (!isTauri()) return;
  void invoke("power_action", { action }).catch(() => {});
}

export function setWinKeyHookEnabled(enabled: boolean): void {
  if (!isTauri()) return;
  void invoke("set_win_key_hook_enabled", { enabled }).catch(() => {});
}
