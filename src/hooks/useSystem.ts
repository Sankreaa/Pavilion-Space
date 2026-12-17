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
  batteryPercent: number | null;
  batteryCharging: boolean;
  wifiSsid: string | null;
  wifiSignal: number | null;
}

interface RawSystemStatus {
  volume_percent: number;
  muted: boolean;
  battery_percent: number | null;
  battery_charging: boolean;
  wifi_ssid: string | null;
  wifi_signal: number | null;
}

export interface MediaInfo {
  title: string;
  artist: string;
  playing: boolean;
}

export type MediaAction = "play_pause" | "next" | "prev";

export interface ProcessMemInfo {
  name: string;
  memoryBytes: number;
}

export interface SystemMonitorStats {
  cpuPercent: number;
  memUsedBytes: number;
  memTotalBytes: number;
  topProcesses: ProcessMemInfo[];
}

interface RawProcessMemInfo {
  name: string;
  memory_bytes: number;
}

interface RawSystemMonitorStats {
  cpu_percent: number;
  mem_used_bytes: number;
  mem_total_bytes: number;
  top_processes: RawProcessMemInfo[];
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
    const timer = window.setInterval(poll, 1500);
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

export function setVolume(percent: number): void {
  if (!isTauri()) return;
  void invoke("set_volume", { percent: Math.max(0, Math.min(100, Math.round(percent))) }).catch(
    () => {},
  );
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
  void invoke("launch_dock_app", { id }).catch((error) => {
    console.warn(`Pavilion: could not launch dock app "${id}"`, error);
  });
}

export function quitPavilion(): void {
  if (!isTauri()) return;
  void invoke("quit_app").catch(() => {});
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
