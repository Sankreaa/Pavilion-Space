import { type MouseEvent, useEffect, useMemo, useState } from "react";
import {
  ArrowDownUp,
  BatteryCharging,
  BatteryFull,
  BatteryLow,
  BatteryMedium,
  Bell,
  Bluetooth,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Cpu,
  HardDrive,
  Lock,
  Mic,
  MicOff,
  Monitor,
  Music,
  PanelBottom,
  Pause,
  Play,
  Power,
  Rocket,
  Search,
  Settings,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sun,
  Volume1,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from "lucide-react";
import { useClock } from "../hooks/useClock";
import {
  formatBytes,
  activateTrayItem,
  formatSpeed,
  getTrayItems,
  openNativeTray,
  getBrightness,
  launchFilePath,
  openClipboardHistory,
  openNotifications,
  quitTrayItem,
  searchSpotlightApps,
  setBrightness,
  snapActiveWindow,
  toggleMicMute,
  type SpotlightApp,
  type TrayItem,
  getAutohideDock,
  getAutostart,
  launchDockApp,
  quitPavilion,
  sendMediaControl,
  setAutohideDock,
  setAutostart,
  setTopbarExpanded,
  setVolume,
  toggleMute,
  useActiveWindowTitle,
  useMediaInfo,
  useNetworkStats,
  useSystemMonitor,
  PAVILION_ACCENTS,
  getAudioOutputs,
  getTaskbarHidden,
  restartPavilion,
  setAudioOutput,
  type AudioOutputDevice,
  setDockShowDelayMs,
  setGenieDurationMs,
  setGenieEnabled,
  setTaskbarHidden,
  usePavilionPrefs,
  useSystemStatus,
} from "../hooks/useSystem";

type OpenPanel =
  | null
  | "File"
  | "Edit"
  | "View"
  | "Apps"
  | "media"
  | "monitor"
  | "volume"
  | "wifi"
  | "control"
  | "spotlight"
  | "tray"
  | "settings"
  | "calendar";

interface AnchorRect {
  left: number;
  right: number;
}

const MENUS = ["File", "Edit", "View", "Apps"] as const;
const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"] as const;

function clampPopoverLeft(targetLeft: number, width: number): number {
  const maxLeft = Math.max(8, window.innerWidth - width - 8);
  return Math.max(8, Math.min(Math.round(targetLeft), maxLeft));
}

function buildCalendarDays(year: number, month: number) {
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const daysInPrev = new Date(year, month, 0).getDate();
  const cells: Array<{ day: number; offset: -1 | 0 | 1 }> = [];

  for (let i = firstDay - 1; i >= 0; i--) {
    cells.push({ day: daysInPrev - i, offset: -1 });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ day: d, offset: 0 });
  }
  const trailing = cells.length <= 35 ? 35 - cells.length : 42 - cells.length;
  for (let d = 1; d <= trailing; d++) {
    cells.push({ day: d, offset: 1 });
  }
  return cells;
}

function evalQuickMath(input: string): string | null {
  const cleaned = input.trim();
  if (!cleaned || !/^[0-9+\-*/().\s]+$/.test(cleaned) || !/[+\-*/]/.test(cleaned)) {
    return null;
  }
  try {
    const fn = new Function(`"use strict"; return (${cleaned});`);
    const val = fn();
    if (typeof val === "number" && Number.isFinite(val)) {
      return Number.isInteger(val) ? String(val) : String(Number(val.toFixed(4)));
    }
  } catch {
    // ignore invalid expressions
  }
  return null;
}

export function TopBar() {
  const [prefs, updatePrefs, resetPrefs] = usePavilionPrefs();
  const [settingsTab, setSettingsTab] = useState<"general" | "appearance" | "system">("general");
  const [taskbarHidden, setTaskbarHiddenState] = useState(true);
  const [backupNotice, setBackupNotice] = useState<string | null>(null);
  const { date, time } = useClock(prefs.clock24h);
  const stats = useNetworkStats();
  const status = useSystemStatus();
  const media = useMediaInfo();
  const activeApp = useActiveWindowTitle();

  const [openPanel, setOpenPanel] = useState<OpenPanel>(null);
  const [anchor, setAnchor] = useState<AnchorRect | null>(null);
  const [autohide, setAutohide] = useState(true);
  const [autostart, setAutostartState] = useState(false);
  const [trayItems, setTrayItems] = useState<TrayItem[]>([]);
  const [trayLoading, setTrayLoading] = useState(false);
  const [hoveredTray, setHoveredTray] = useState<string | null>(null);
  const [selectedTray, setSelectedTray] = useState<TrayItem | null>(null);
  const [brightness, setBrightnessState] = useState<number | null>(null);
  const [audioOutputs, setAudioOutputs] = useState<AudioOutputDevice[]>([]);
  const [spotQuery, setSpotQuery] = useState("");
  const [spotResults, setSpotResults] = useState<SpotlightApp[]>([]);
  const [spotIdx, setSpotIdx] = useState(0);

  const monitor = useSystemMonitor(openPanel === "monitor");

  const now = new Date();
  const [calMonth, setCalMonth] = useState(() => ({
    year: now.getFullYear(),
    month: now.getMonth(),
  }));

  useEffect(() => {
    void getAutohideDock().then(setAutohide);
    void getAutostart().then(setAutostartState);
    setGenieEnabled(prefs.genieEnabled);
    setGenieDurationMs(prefs.genieDurationMs);
    setDockShowDelayMs(prefs.dockShowDelayMs);
    void getTaskbarHidden().then(setTaskbarHiddenState);
  }, []);

  useEffect(() => {
    setTopbarExpanded(openPanel !== null);
    if (openPanel === "tray") {
      setSelectedTray(null);
      setHoveredTray(null);
      setTrayLoading(true);
      void getTrayItems().then((items) => {
        setTrayItems(items);
        setTrayLoading(false);
      });
    } else if (openPanel === "control") {
      void getAudioOutputs().then(setAudioOutputs);
      void getBrightness().then((b) => {
        if (b !== null) setBrightnessState(b);
      });
    } else if (openPanel === "spotlight") {
      setSpotQuery("");
      setSpotIdx(0);
      void searchSpotlightApps("").then(setSpotResults);
    }
  }, [openPanel]);

  useEffect(() => {
    if (openPanel !== "spotlight") return;
    setSpotIdx(0);
    void searchSpotlightApps(spotQuery).then(setSpotResults);
  }, [spotQuery, openPanel]);

  useEffect(() => {
    if (openPanel === "media" && !media) {
      setOpenPanel(null);
    }
  }, [openPanel, media]);

  useEffect(() => {
    if (!openPanel) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenPanel(null);
    };
    const onBlur = () => setOpenPanel(null);
    window.addEventListener("keydown", onKey);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("blur", onBlur);
    };
  }, [openPanel]);

  const calendarCells = useMemo(
    () => buildCalendarDays(calMonth.year, calMonth.month),
    [calMonth.year, calMonth.month],
  );

  const calendarLabel = useMemo(
    () =>
      new Date(calMonth.year, calMonth.month, 1).toLocaleDateString(undefined, {
        month: "long",
        year: "numeric",
      }),
    [calMonth.year, calMonth.month],
  );

  const togglePanel = (
    panel: Exclude<OpenPanel, null>,
    event?: MouseEvent<HTMLButtonElement>,
  ) => {
    if (openPanel === panel) {
      setOpenPanel(null);
      return;
    }
    if (event) {
      const rect = event.currentTarget.getBoundingClientRect();
      setAnchor({ left: rect.left, right: rect.right });
    }
    if (panel === "calendar") {
      const today = new Date();
      setCalMonth({ year: today.getFullYear(), month: today.getMonth() });
    }
    setOpenPanel(panel);
  };

  const leftPopoverStyle = (width: number) => ({
    left: clampPopoverLeft(anchor?.left ?? 112, width),
    width,
  });

  const rightPopoverStyle = (width: number) => ({
    left: clampPopoverLeft((anchor?.right ?? window.innerWidth - 12) - width, width),
    width,
  });

  const shiftMonth = (delta: number) => {
    setCalMonth(({ year, month }) => {
      const next = new Date(year, month + delta, 1);
      return { year: next.getFullYear(), month: next.getMonth() };
    });
  };

  const resetToToday = () => {
    const today = new Date();
    setCalMonth({ year: today.getFullYear(), month: today.getMonth() });
  };

  const toggleAutohide = () => {
    const next = !autohide;
    setAutohide(next);
    void setAutohideDock(next);
  };

  const toggleAutostart = () => {
    const next = !autostart;
    void setAutostart(next).then(setAutostartState);
  };

  const runAndClose = (fn: () => void) => {
    setOpenPanel(null);
    fn();
  };

  const renderVolumeIcon = () => {
    if (status.muted || status.volumePercent === 0) {
      return <VolumeX size={14} strokeWidth={2.2} />;
    }
    if (status.volumePercent < 50) {
      return <Volume1 size={14} strokeWidth={2.2} />;
    }
    return <Volume2 size={14} strokeWidth={2.2} />;
  };

  const renderBatteryIcon = () => {
    const pct = status.batteryPercent ?? 100;
    if (status.batteryCharging) return <BatteryCharging size={15} strokeWidth={2.2} />;
    if (pct <= 20) return <BatteryLow size={15} strokeWidth={2.2} />;
    if (pct <= 65) return <BatteryMedium size={15} strokeWidth={2.2} />;
    return <BatteryFull size={15} strokeWidth={2.2} />;
  };

  const memPercent =
    monitor && monitor.memTotalBytes > 0
      ? Math.min(100, (monitor.memUsedBytes / monitor.memTotalBytes) * 100)
      : 0;

  return (
    <div className="topbar-shell">
      <header className="topbar">
        <div className="topbar__left">
          <button
            type="button"
            className="topbar__power"
            aria-label="Power"
            title="Keluar dari Pavilion Space"
            onClick={quitPavilion}
          >
            <Power size={13} strokeWidth={2.4} />
          </button>
          <span className="topbar__app" title={activeApp}>
            {activeApp}
          </span>
          <nav className="topbar__menus" aria-label="Menu aplikasi">
            {MENUS.map((menu) => (
              <button
                key={menu}
                type="button"
                className={`topbar__menu${openPanel === menu ? " is-active" : ""}`}
                onClick={(e) => togglePanel(menu, e)}
              >
                {menu}
              </button>
            ))}
          </nav>
        </div>

        <div className="topbar__center">
          {prefs.showNowPlaying && media && (
            <button
              type="button"
              className={`topbar__media${openPanel === "media" ? " is-active" : ""}${
                media.playing ? " is-playing" : ""
              }`}
              title={media.artist ? `${media.title} — ${media.artist}` : media.title}
              onClick={(e) => togglePanel("media", e)}
            >
              <Music size={12} strokeWidth={2.3} className="topbar__media-icon" />
              <span className="topbar__media-text">
                {media.title}
                {media.artist ? ` — ${media.artist}` : ""}
              </span>
            </button>
          )}
        </div>

        <div className="topbar__right">
          <span className="topbar__rec" aria-hidden="true" />
          {prefs.showNetworkSpeed && (
          <button
            type="button"
            className={`topbar__icon-btn topbar__net${openPanel === "monitor" ? " is-active" : ""}`}
            title="System Monitor (CPU, RAM & Jaringan)"
            onClick={(e) => togglePanel("monitor", e)}
          >
            <ArrowDownUp size={12} strokeWidth={2.2} />
            <span>{formatSpeed(stats.downBps + stats.upBps)}</span>
            <span className="topbar__sigma">Σ</span>
            <span>{formatBytes(stats.totalBytes)}</span>
          </button>
          )}
          <button
            type="button"
            className={`topbar__icon-btn topbar__mic-btn${status.micMuted ? " is-muted" : ""}`}
            aria-label={status.micMuted ? "Mikrofon dibisukan" : "Mikrofon aktif"}
            title={status.micMuted ? "Unmute Mikrofon" : "Mute Mikrofon"}
            onClick={() => toggleMicMute()}
          >
            {status.micMuted ? (
              <MicOff size={13} strokeWidth={2.2} />
            ) : (
              <Mic size={13} strokeWidth={2.2} className="topbar__mic" />
            )}
          </button>
          <button
            type="button"
            className={`topbar__icon-btn${openPanel === "wifi" ? " is-active" : ""}`}
            aria-label="Wi-Fi"
            title={status.wifiSsid ? `Wi-Fi: ${status.wifiSsid}` : "Wi-Fi"}
            onClick={(e) => togglePanel("wifi", e)}
          >
            {status.wifiSsid ? (
              <Wifi size={14} strokeWidth={2.2} />
            ) : (
              <WifiOff size={14} strokeWidth={2.2} />
            )}
          </button>
          <button
            type="button"
            className={`topbar__icon-btn${openPanel === "volume" ? " is-active" : ""}`}
            aria-label={status.muted ? "Volume dibisukan" : `Volume ${status.volumePercent}%`}
            title="Atur Volume"
            onClick={(e) => togglePanel("volume", e)}
          >
            {renderVolumeIcon()}
            <span>{status.muted ? "Mute" : `${status.volumePercent}%`}</span>
          </button>
          {status.batteryPercent !== null && (
            <span
              className="topbar__stat"
              title={
                status.batteryCharging
                  ? `Baterai ${status.batteryPercent}% (Mengisi daya)`
                  : `Baterai ${status.batteryPercent}%`
              }
            >
              {renderBatteryIcon()}
              <span>{status.batteryPercent}%</span>
            </span>
          )}
          <button
            type="button"
            className={`topbar__icon-btn${openPanel === "spotlight" ? " is-active" : ""}`}
            aria-label="Spotlight Search"
            title="Spotlight Search"
            onClick={(e) => togglePanel("spotlight", e)}
          >
            <Search size={13.5} strokeWidth={2.2} />
          </button>
          <button
            type="button"
            className={`topbar__icon-btn topbar__tray-btn${openPanel === "tray" ? " is-active" : ""}`}
            aria-label="System Tray"
            title="System Tray"
            onClick={(e) => togglePanel("tray", e)}
          >
            <ChevronUp size={14} strokeWidth={2.3} />
          </button>
          <button
            type="button"
            className={`topbar__icon-btn${openPanel === "control" ? " is-active" : ""}`}
            aria-label="Control Center"
            title="Control Center"
            onClick={(e) => togglePanel("control", e)}
          >
            <SlidersHorizontal size={13.5} strokeWidth={2.2} />
          </button>
          <button
            type="button"
            className={`topbar__icon-btn${openPanel === "settings" ? " is-active" : ""}`}
            aria-label="Pengaturan"
            title="Pavilion Settings"
            onClick={(e) => togglePanel("settings", e)}
          >
            <Settings size={13.5} strokeWidth={2.2} />
          </button>
          <button
            type="button"
            className="topbar__icon-btn"
            aria-label="Notifikasi"
            title="Notification Center (Win+N)"
            onClick={() => {
              setOpenPanel(null);
              openNotifications();
            }}
          >
            <Bell size={13.5} strokeWidth={2.2} />
          </button>
          <button
            type="button"
            className={`topbar__icon-btn topbar__clock-btn${
              openPanel === "calendar" ? " is-active" : ""
            }`}
            title="Buka Kalender"
            onClick={(e) => togglePanel("calendar", e)}
          >
            {prefs.showDate && <span className="topbar__date">{date}</span>}
            <span className="topbar__time">{time}</span>
          </button>
        </div>
      </header>

      {openPanel && (
        <div className="topbar-backdrop" onClick={() => setOpenPanel(null)}>
          {openPanel === "File" && (
            <div
              className="topbar-popover topbar-popover--left"
              style={leftPopoverStyle(195)}
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                className="topbar-popover__item"
                onClick={() => runAndClose(() => launchDockApp("files"))}
              >
                New Explorer Window
              </button>
              <button
                type="button"
                className="topbar-popover__item"
                onClick={() => runAndClose(() => launchDockApp("terminal"))}
              >
                Open Terminal
              </button>
              <button
                type="button"
                className="topbar-popover__item"
                onClick={() => runAndClose(() => launchDockApp("settings"))}
              >
                Windows Settings
              </button>
              <div className="topbar-popover__sep" />
              <button
                type="button"
                className="topbar-popover__item is-danger"
                onClick={() => runAndClose(quitPavilion)}
              >
                Quit Pavilion Space
              </button>
            </div>
          )}

          {openPanel === "Edit" && (
            <div
              className="topbar-popover topbar-popover--left"
              style={leftPopoverStyle(185)}
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                className="topbar-popover__item"
                onClick={() => runAndClose(() => openClipboardHistory())}
              >
                Clipboard History (Win+V)
              </button>
              <button
                type="button"
                className="topbar-popover__item"
                onClick={() => runAndClose(() => launchDockApp("notes"))}
              >
                Open Notepad
              </button>
              <button
                type="button"
                className="topbar-popover__item"
                onClick={() => runAndClose(() => launchDockApp("trash"))}
              >
                Open Recycle Bin
              </button>
            </div>
          )}

          {openPanel === "View" && (
            <div
              className="topbar-popover topbar-popover--left"
              style={leftPopoverStyle(205)}
              onClick={(e) => e.stopPropagation()}
            >
              <button type="button" className="topbar-popover__item" onClick={toggleAutohide}>
                <span>Auto-Hide Dock</span>
                {autohide && <Check size={13} />}
              </button>
              <button type="button" className="topbar-popover__item" onClick={toggleAutostart}>
                <span>Launch at Startup</span>
                {autostart && <Check size={13} />}
              </button>
              <div className="topbar-popover__sep" />
              <button
                type="button"
                className="topbar-popover__item"
                onClick={() => runAndClose(() => launchDockApp("desktop"))}
              >
                Show Desktop (Win+D)
              </button>
              <div className="topbar-popover__sep" />
              <button
                type="button"
                className="topbar-popover__item"
                onClick={() => runAndClose(() => snapActiveWindow("left"))}
              >
                Snap Window Left
              </button>
              <button
                type="button"
                className="topbar-popover__item"
                onClick={() => runAndClose(() => snapActiveWindow("right"))}
              >
                Snap Window Right
              </button>
              <button
                type="button"
                className="topbar-popover__item"
                onClick={() => runAndClose(() => snapActiveWindow("center"))}
              >
                Center Window
              </button>
              <button
                type="button"
                className="topbar-popover__item"
                onClick={() => runAndClose(() => snapActiveWindow("maximize"))}
              >
                Maximize Window
              </button>
            </div>
          )}

          {openPanel === "Apps" && (
            <div
              className="topbar-popover topbar-popover--left"
              style={leftPopoverStyle(190)}
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                className="topbar-popover__item"
                onClick={() => runAndClose(() => launchDockApp("taskmgr"))}
              >
                Task Manager
              </button>
              <button
                type="button"
                className="topbar-popover__item"
                onClick={() => runAndClose(() => launchDockApp("terminal"))}
              >
                Terminal
              </button>
              <button
                type="button"
                className="topbar-popover__item"
                onClick={() => runAndClose(() => launchDockApp("files"))}
              >
                File Explorer
              </button>
              <button
                type="button"
                className="topbar-popover__item"
                onClick={() => runAndClose(() => launchDockApp("settings"))}
              >
                Settings
              </button>
              <button
                type="button"
                className="topbar-popover__item"
                onClick={() => runAndClose(() => launchDockApp("store"))}
              >
                Microsoft Store
              </button>
            </div>
          )}

          {openPanel === "media" && media && (
            <div
              className="topbar-popover topbar-popover--center topbar-media"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="topbar-popover__header">
                <span>Now Playing</span>
                <span className="topbar-media__badge">
                  {media.playing ? "Playing" : "Paused"}
                </span>
              </div>
              <div className="topbar-media__title" title={media.title}>
                {media.title}
              </div>
              {media.artist && (
                <div className="topbar-media__artist" title={media.artist}>
                  {media.artist}
                </div>
              )}
              <div className="topbar-media__controls">
                <button
                  type="button"
                  className="topbar-media__btn"
                  aria-label="Sebelumnya"
                  title="Previous"
                  onClick={() => sendMediaControl("prev")}
                >
                  <SkipBack size={15} strokeWidth={2.2} />
                </button>
                <button
                  type="button"
                  className="topbar-media__btn is-primary"
                  aria-label={media.playing ? "Pause" : "Play"}
                  title={media.playing ? "Pause" : "Play"}
                  onClick={() => sendMediaControl("play_pause")}
                >
                  {media.playing ? (
                    <Pause size={16} strokeWidth={2.2} />
                  ) : (
                    <Play size={16} strokeWidth={2.2} />
                  )}
                </button>
                <button
                  type="button"
                  className="topbar-media__btn"
                  aria-label="Berikutnya"
                  title="Next"
                  onClick={() => sendMediaControl("next")}
                >
                  <SkipForward size={15} strokeWidth={2.2} />
                </button>
              </div>
            </div>
          )}

          {openPanel === "monitor" && (
            <div
              className="topbar-popover topbar-popover--right topbar-monitor"
              style={rightPopoverStyle(256)}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="topbar-popover__header">
                <span>System Monitor</span>
                <span className="topbar-monitor__sub">
                  ↓ {formatSpeed(stats.downBps)} · ↑ {formatSpeed(stats.upBps)}
                </span>
              </div>

              <div className="topbar-monitor__metric">
                <div className="topbar-monitor__row">
                  <span className="topbar-monitor__label">
                    <Cpu size={12} strokeWidth={2.2} /> CPU
                  </span>
                  <span className="topbar-monitor__val">
                    {monitor ? `${monitor.cpuPercent.toFixed(1)}%` : "…"}
                  </span>
                </div>
                <div className="topbar-monitor__bar">
                  <div
                    className="topbar-monitor__fill is-cpu"
                    style={{ width: `${monitor ? Math.min(100, monitor.cpuPercent) : 0}%` }}
                  />
                </div>
              </div>

              <div className="topbar-monitor__metric">
                <div className="topbar-monitor__row">
                  <span className="topbar-monitor__label">
                    <HardDrive size={12} strokeWidth={2.2} /> RAM
                  </span>
                  <span className="topbar-monitor__val">
                    {monitor
                      ? `${formatBytes(monitor.memUsedBytes)} / ${formatBytes(monitor.memTotalBytes)}`
                      : "…"}
                  </span>
                </div>
                <div className="topbar-monitor__bar">
                  <div
                    className="topbar-monitor__fill is-ram"
                    style={{ width: `${memPercent}%` }}
                  />
                </div>
              </div>

              <div className="topbar-popover__sep" />
              <div className="topbar-monitor__section-title">Top RAM Apps</div>
              <div className="topbar-monitor__procs">
                {monitor && monitor.topProcesses.length > 0 ? (
                  monitor.topProcesses.map((proc) => (
                    <div key={proc.name} className="topbar-monitor__proc">
                      <span className="topbar-monitor__proc-name" title={proc.name}>
                        {proc.name}
                      </span>
                      <span className="topbar-monitor__proc-mem">
                        {formatBytes(proc.memoryBytes)}
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="topbar-popover__meta">Memuat data proses…</div>
                )}
              </div>

              <div className="topbar-popover__sep" />
              <button
                type="button"
                className="topbar-popover__item"
                onClick={() => runAndClose(() => launchDockApp("taskmgr"))}
              >
                Open Task Manager...
              </button>
            </div>
          )}

          {openPanel === "volume" && (
            <div
              className="topbar-popover topbar-popover--right"
              style={rightPopoverStyle(220)}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="topbar-popover__header">
                <span>Sound</span>
                <span>{status.muted ? "Muted" : `${status.volumePercent}%`}</span>
              </div>
              <div className="topbar-popover__slider-row">
                <button
                  type="button"
                  className="topbar-popover__mini-btn"
                  onClick={toggleMute}
                  title={status.muted ? "Unmute" : "Mute"}
                >
                  {renderVolumeIcon()}
                </button>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={status.muted ? 0 : status.volumePercent}
                  onChange={(e) => setVolume(Number(e.target.value))}
                  className="topbar-slider"
                />
              </div>
            </div>
          )}

          {openPanel === "wifi" && (
            <div
              className="topbar-popover topbar-popover--right"
              style={rightPopoverStyle(220)}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="topbar-popover__header">
                <span>Wi-Fi</span>
                <span>{status.wifiSignal !== null ? `${status.wifiSignal}%` : "—"}</span>
              </div>
              <div className="topbar-popover__meta">
                {status.wifiSsid ?? "Tidak terhubung ke Wi-Fi"}
              </div>
              <div className="topbar-popover__sep" />
              <button
                type="button"
                className="topbar-popover__item"
                onClick={() => runAndClose(() => launchDockApp("wifi-settings"))}
              >
                Network Settings...
              </button>
            </div>
          )}

          {openPanel === "control" && (
            <div
              className="topbar-popover topbar-popover--right topbar-control"
              style={rightPopoverStyle(286)}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="topbar-control__grid">
                <button
                  type="button"
                  className={`topbar-control__tile${status.wifiSsid ? " is-on" : ""}`}
                  onClick={() => runAndClose(() => launchDockApp("wifi-settings"))}
                >
                  <span className="topbar-control__badge">
                    {status.wifiSsid ? <Wifi size={15} /> : <WifiOff size={15} />}
                  </span>
                  <span className="topbar-control__info">
                    <span className="topbar-control__name">Wi-Fi</span>
                    <span className="topbar-control__sub">
                      {status.wifiSsid ?? "Disconnected"}
                    </span>
                  </span>
                </button>

                <button
                  type="button"
                  className="topbar-control__tile"
                  onClick={() => runAndClose(() => launchDockApp("bluetooth-settings"))}
                >
                  <span className="topbar-control__badge">
                    <Bluetooth size={15} />
                  </span>
                  <span className="topbar-control__info">
                    <span className="topbar-control__name">Bluetooth</span>
                    <span className="topbar-control__sub">Settings</span>
                  </span>
                </button>

                <button
                  type="button"
                  className={`topbar-control__tile${autohide ? " is-on" : ""}`}
                  onClick={toggleAutohide}
                >
                  <span className="topbar-control__badge">
                    <PanelBottom size={15} />
                  </span>
                  <span className="topbar-control__info">
                    <span className="topbar-control__name">Auto-Hide</span>
                    <span className="topbar-control__sub">{autohide ? "On" : "Off"}</span>
                  </span>
                </button>

                <button
                  type="button"
                  className={`topbar-control__tile${autostart ? " is-on" : ""}`}
                  onClick={toggleAutostart}
                >
                  <span className="topbar-control__badge">
                    <Rocket size={15} />
                  </span>
                  <span className="topbar-control__info">
                    <span className="topbar-control__name">Startup</span>
                    <span className="topbar-control__sub">{autostart ? "Enabled" : "Off"}</span>
                  </span>
                </button>
              </div>

              <div className="topbar-control__card">
                <div className="topbar-control__card-head">
                  <span>Sound</span>
                  <span className="topbar-control__sub">
                    {status.muted ? "Muted" : `${status.volumePercent}%`}
                  </span>
                </div>
                <div className="topbar-popover__slider-row">
                  <button
                    type="button"
                    className="topbar-popover__mini-btn"
                    onClick={toggleMute}
                    title={status.muted ? "Unmute" : "Mute"}
                  >
                    {renderVolumeIcon()}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={status.muted ? 0 : status.volumePercent}
                    onChange={(e) => setVolume(Number(e.target.value))}
                    className="topbar-slider"
                  />
                </div>
                {audioOutputs.length > 1 && (
                  <div className="topbar-audio-list">
                    {audioOutputs.map((dev) => (
                      <button
                        key={dev.id}
                        type="button"
                        className={`topbar-audio-item${dev.is_default ? " is-active" : ""}`}
                        onClick={() => {
                          setAudioOutputs((prev) =>
                            prev.map((d) => ({ ...d, is_default: d.id === dev.id }))
                          );
                          void setAudioOutput(dev.id);
                        }}
                      >
                        <span className="topbar-audio-item__dot" />
                        <span className="topbar-audio-item__name">{dev.name}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {brightness !== null && (
                <div className="topbar-control__section">
                  <div className="topbar-control__label">
                    <span>Display</span>
                    <span>{brightness}%</span>
                  </div>
                  <div className="topbar-volume-row">
                    <Sun size={14} strokeWidth={2.2} style={{ opacity: 0.85, flex: "none" }} />
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={brightness}
                      aria-label="Kecerahan Layar"
                      className="topbar-slider"
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setBrightnessState(val);
                        setBrightness(val);
                      }}
                    />
                  </div>
                </div>
              )}

              <div className="topbar-control__actions">
                <button
                  type="button"
                  className="topbar-control__action"
                  onClick={() => runAndClose(() => launchDockApp("display-settings"))}
                >
                  <Monitor size={13} />
                  <span>Display</span>
                </button>
                <button
                  type="button"
                  className="topbar-control__action"
                  onClick={() => runAndClose(() => launchDockApp("settings"))}
                >
                  <Settings size={13} />
                  <span>Settings</span>
                </button>
                <button
                  type="button"
                  className="topbar-control__action"
                  onClick={() => runAndClose(() => launchDockApp("lock"))}
                >
                  <Lock size={13} />
                  <span>Lock</span>
                </button>
              </div>
            </div>
          )}

          {openPanel === "spotlight" && (() => {
            const mathVal = evalQuickMath(spotQuery);
            return (
              <div
                className="topbar-popover topbar-popover--center topbar-spotlight"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="topbar-spotlight__input-row">
                  <Search size={15} strokeWidth={2.2} className="topbar-spotlight__icon" />
                  <input
                    type="text"
                    autoFocus
                    className="topbar-spotlight__input"
                    placeholder="Cari aplikasi atau hitung (mis. 250*1.11)..."
                    value={spotQuery}
                    onChange={(e) => setSpotQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "ArrowDown") {
                        e.preventDefault();
                        setSpotIdx((i) => Math.min(i + 1, Math.max(0, spotResults.length - 1)));
                      } else if (e.key === "ArrowUp") {
                        e.preventDefault();
                        setSpotIdx((i) => Math.max(0, i - 1));
                      } else if (e.key === "Enter" && spotResults[spotIdx]) {
                        e.preventDefault();
                        const chosen = spotResults[spotIdx];
                        setOpenPanel(null);
                        launchFilePath(chosen.path);
                      }
                    }}
                  />
                </div>

                {mathVal !== null && (
                  <div className="topbar-spotlight__math">
                    <span className="topbar-spotlight__math-expr">{spotQuery.trim()} =</span>
                    <strong className="topbar-spotlight__math-val">{mathVal}</strong>
                  </div>
                )}

                <div className="topbar-spotlight__list">
                  {spotResults.length === 0 ? (
                    <div className="topbar-tray__empty">Tidak ada aplikasi cocok</div>
                  ) : (
                    spotResults.map((app, idx) => (
                      <button
                        key={app.path || app.name}
                        type="button"
                        className={`topbar-spotlight__item${idx === spotIdx ? " is-selected" : ""}`}
                        onMouseEnter={() => setSpotIdx(idx)}
                        onClick={() => {
                          setOpenPanel(null);
                          launchFilePath(app.path);
                        }}
                      >
                        <span className="topbar-spotlight__name">{app.name}</span>
                        <span className="topbar-spotlight__cat">{app.category}</span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            );
          })()}

          {openPanel === "settings" && (
            <div
              className="topbar-popover topbar-popover--right topbar-settings"
              style={rightPopoverStyle(318)}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="topbar-popover__header">
                <span>Pavilion Settings</span>
                <div className="topbar-settings__tabs" role="tablist">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={settingsTab === "general"}
                    className={`topbar-settings__tab${settingsTab === "general" ? " is-active" : ""}`}
                    onClick={() => setSettingsTab("general")}
                  >
                    General
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={settingsTab === "appearance"}
                    className={`topbar-settings__tab${settingsTab === "appearance" ? " is-active" : ""}`}
                    onClick={() => setSettingsTab("appearance")}
                  >
                    Tampilan
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={settingsTab === "system"}
                    className={`topbar-settings__tab${settingsTab === "system" ? " is-active" : ""}`}
                    onClick={() => setSettingsTab("system")}
                  >
                    System
                  </button>
                </div>
              </div>

              {settingsTab === "general" && (
                <div className="topbar-settings__list">
                  <label className="topbar-settings__row">
                    <div className="topbar-settings__info">
                      <span className="topbar-settings__label">Auto-Hide Dock</span>
                      <span className="topbar-settings__desc">Sembunyikan Dock otomatis</span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={autohide}
                      className={`topbar-settings__switch${autohide ? " is-on" : ""}`}
                      onClick={toggleAutohide}
                    >
                      <span className="topbar-settings__thumb" />
                    </button>
                  </label>

                  <label className="topbar-settings__row">
                    <div className="topbar-settings__info">
                      <span className="topbar-settings__label">Dock Magnification</span>
                      <span className="topbar-settings__desc">Efek gelombang saat hover</span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={prefs.dockMagnification}
                      className={`topbar-settings__switch${prefs.dockMagnification ? " is-on" : ""}`}
                      onClick={() => updatePrefs({ dockMagnification: !prefs.dockMagnification })}
                    >
                      <span className="topbar-settings__thumb" />
                    </button>
                  </label>

                  <div className="topbar-settings__row">
                    <div className="topbar-settings__info">
                      <span className="topbar-settings__label">Ukuran Ikon Dock</span>
                      <span className="topbar-settings__desc">Kecil, normal, atau besar</span>
                    </div>
                    <div className="topbar-settings__seg">
                      {(
                        [
                          ["compact", "S"],
                          ["normal", "M"],
                          ["large", "L"],
                        ] as const
                      ).map(([sizeKey, label]) => (
                        <button
                          key={sizeKey}
                          type="button"
                          className={`topbar-settings__seg-btn${
                            prefs.dockSize === sizeKey ? " is-active" : ""
                          }`}
                          onClick={() => updatePrefs({ dockSize: sizeKey })}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="topbar-settings__row">
                    <div className="topbar-settings__info">
                      <span className="topbar-settings__label">Animasi Genie</span>
                      <span className="topbar-settings__desc">Efek minimize ala macOS</span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={prefs.genieEnabled}
                      className={`topbar-settings__switch${prefs.genieEnabled ? " is-on" : ""}`}
                      onClick={() => updatePrefs({ genieEnabled: !prefs.genieEnabled })}
                    >
                      <span className="topbar-settings__thumb" />
                    </button>
                  </label>

                  <label className="topbar-settings__row">
                    <div className="topbar-settings__info">
                      <span className="topbar-settings__label">Mulai saat Login</span>
                      <span className="topbar-settings__desc">Jalankan otomatis di Windows</span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={autostart}
                      className={`topbar-settings__switch${autostart ? " is-on" : ""}`}
                      onClick={toggleAutostart}
                    >
                      <span className="topbar-settings__thumb" />
                    </button>
                  </label>
                </div>
              )}

              {settingsTab === "appearance" && (
                <div className="topbar-settings__list topbar-settings__list--scroll">
                  <div className="topbar-settings__row">
                    <div className="topbar-settings__info">
                      <span className="topbar-settings__label">Tema</span>
                      <span className="topbar-settings__desc">Tampilan Top Bar & Dock</span>
                    </div>
                    <div className="topbar-settings__seg">
                      {(
                        [
                          ["dark", "Dark"],
                          ["glass", "Glass"],
                          ["light", "Light"],
                        ] as const
                      ).map(([themeKey, label]) => (
                        <button
                          key={themeKey}
                          type="button"
                          className={`topbar-settings__seg-btn topbar-settings__seg-btn--wide${
                            prefs.theme === themeKey ? " is-active" : ""
                          }`}
                          onClick={() => updatePrefs({ theme: themeKey })}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="topbar-settings__row">
                    <div className="topbar-settings__info">
                      <span className="topbar-settings__label">Warna Aksen</span>
                    </div>
                    <div className="topbar-settings__swatches">
                      {PAVILION_ACCENTS.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          title={item.label}
                          aria-label={item.label}
                          className={`topbar-settings__swatch${
                            prefs.accent === item.value ? " is-active" : ""
                          }`}
                          style={{ background: item.value }}
                          onClick={() => updatePrefs({ accent: item.value })}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="topbar-settings__row topbar-settings__row--col">
                    <div className="topbar-settings__slider-head">
                      <span className="topbar-settings__label">Transparansi</span>
                      <span className="topbar-settings__desc">{prefs.opacity}%</span>
                    </div>
                    <input
                      type="range"
                      min={65}
                      max={100}
                      value={prefs.opacity}
                      className="topbar-settings__range"
                      onChange={(e) => updatePrefs({ opacity: Number(e.target.value) })}
                    />
                  </div>

                  <div className="topbar-settings__row">
                    <div className="topbar-settings__info">
                      <span className="topbar-settings__label">Gaya Dock</span>
                    </div>
                    <div className="topbar-settings__seg">
                      {(
                        [
                          ["rounded", "Round"],
                          ["pill", "Pill"],
                          ["minimal", "Sharp"],
                        ] as const
                      ).map(([styleKey, label]) => (
                        <button
                          key={styleKey}
                          type="button"
                          className={`topbar-settings__seg-btn topbar-settings__seg-btn--wide${
                            prefs.dockStyle === styleKey ? " is-active" : ""
                          }`}
                          onClick={() => updatePrefs({ dockStyle: styleKey })}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="topbar-settings__row">
                    <div className="topbar-settings__info">
                      <span className="topbar-settings__label">Format Jam 24 Jam</span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={prefs.clock24h}
                      className={`topbar-settings__switch${prefs.clock24h ? " is-on" : ""}`}
                      onClick={() => updatePrefs({ clock24h: !prefs.clock24h })}
                    >
                      <span className="topbar-settings__thumb" />
                    </button>
                  </label>

                  <label className="topbar-settings__row">
                    <div className="topbar-settings__info">
                      <span className="topbar-settings__label">Tampilkan Tanggal</span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={prefs.showDate}
                      className={`topbar-settings__switch${prefs.showDate ? " is-on" : ""}`}
                      onClick={() => updatePrefs({ showDate: !prefs.showDate })}
                    >
                      <span className="topbar-settings__thumb" />
                    </button>
                  </label>

                  <label className="topbar-settings__row">
                    <div className="topbar-settings__info">
                      <span className="topbar-settings__label">Speed Jaringan</span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={prefs.showNetworkSpeed}
                      className={`topbar-settings__switch${prefs.showNetworkSpeed ? " is-on" : ""}`}
                      onClick={() => updatePrefs({ showNetworkSpeed: !prefs.showNetworkSpeed })}
                    >
                      <span className="topbar-settings__thumb" />
                    </button>
                  </label>

                  <label className="topbar-settings__row">
                    <div className="topbar-settings__info">
                      <span className="topbar-settings__label">Mode Hemat (Reduce Motion)</span>
                      <span className="topbar-settings__desc">Matikan blur & transisi</span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={prefs.reduceMotion}
                      className={`topbar-settings__switch${prefs.reduceMotion ? " is-on" : ""}`}
                      onClick={() => updatePrefs({ reduceMotion: !prefs.reduceMotion })}
                    >
                      <span className="topbar-settings__thumb" />
                    </button>
                  </label>
                </div>
              )}

              {settingsTab === "system" && (
                <div className="topbar-settings__list topbar-settings__list--scroll">
                  <label className="topbar-settings__row">
                    <div className="topbar-settings__info">
                      <span className="topbar-settings__label">Sembunyikan Taskbar Windows</span>
                      <span className="topbar-settings__desc">Matikan untuk memulihkan taskbar asli</span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={taskbarHidden}
                      className={`topbar-settings__switch${taskbarHidden ? " is-on" : ""}`}
                      onClick={() => {
                        const next = !taskbarHidden;
                        setTaskbarHiddenState(next);
                        void setTaskbarHidden(next).then(setTaskbarHiddenState);
                      }}
                    >
                      <span className="topbar-settings__thumb" />
                    </button>
                  </label>

                  <div className="topbar-settings__row">
                    <div className="topbar-settings__info">
                      <span className="topbar-settings__label">Kecepatan Genie</span>
                      <span className="topbar-settings__desc">Durasi animasi minimize</span>
                    </div>
                    <div className="topbar-settings__seg">
                      {(
                        [
                          [280, "Cepat"],
                          [410, "Normal"],
                          [550, "Halus"],
                        ] as const
                      ).map(([ms, label]) => (
                        <button
                          key={ms}
                          type="button"
                          className={`topbar-settings__seg-btn topbar-settings__seg-btn--wide${
                            prefs.genieDurationMs === ms ? " is-active" : ""
                          }`}
                          onClick={() => updatePrefs({ genieDurationMs: ms })}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="topbar-settings__row">
                    <div className="topbar-settings__info">
                      <span className="topbar-settings__label">Delay Muncul Dock</span>
                      <span className="topbar-settings__desc">Saat kursor menyentuh tepi bawah</span>
                    </div>
                    <div className="topbar-settings__seg">
                      {(
                        [
                          [0, "Instan"],
                          [150, "150ms"],
                        ] as const
                      ).map(([ms, label]) => (
                        <button
                          key={ms}
                          type="button"
                          className={`topbar-settings__seg-btn topbar-settings__seg-btn--wide${
                            prefs.dockShowDelayMs === ms ? " is-active" : ""
                          }`}
                          onClick={() => updatePrefs({ dockShowDelayMs: ms })}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="topbar-settings__row">
                    <div className="topbar-settings__info">
                      <span className="topbar-settings__label">Now Playing di Top Bar</span>
                      <span className="topbar-settings__desc">Tampilkan kontrol lagu di tengah</span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={prefs.showNowPlaying}
                      className={`topbar-settings__switch${prefs.showNowPlaying ? " is-on" : ""}`}
                      onClick={() => updatePrefs({ showNowPlaying: !prefs.showNowPlaying })}
                    >
                      <span className="topbar-settings__thumb" />
                    </button>
                  </label>

                  <div className="topbar-settings__row topbar-settings__row--col">
                    <div className="topbar-settings__slider-head">
                      <span className="topbar-settings__label">Backup Pengaturan</span>
                      <span className="topbar-settings__desc">{backupNotice ?? "JSON"}</span>
                    </div>
                    <div style={{ display: "flex", gap: 6 }}>
                      <button
                        type="button"
                        className="topbar-settings__action"
                        onClick={() => {
                          const blob = new Blob([JSON.stringify(prefs, null, 2)], {
                            type: "application/json",
                          });
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement("a");
                          a.href = url;
                          a.download = "pavilion-settings.json";
                          a.click();
                          URL.revokeObjectURL(url);
                          setBackupNotice("Tersimpan");
                          window.setTimeout(() => setBackupNotice(null), 2000);
                        }}
                      >
                        Export
                      </button>
                      <button
                        type="button"
                        className="topbar-settings__action"
                        onClick={() => {
                          const input = document.createElement("input");
                          input.type = "file";
                          input.accept = "application/json,.json";
                          input.onchange = () => {
                            const file = input.files?.[0];
                            if (!file) return;
                            void file.text().then((txt) => {
                              try {
                                const parsed = JSON.parse(txt) as Partial<typeof prefs>;
                                updatePrefs(parsed);
                                setBackupNotice("Dimuat");
                              } catch {
                                setBackupNotice("File tidak valid");
                              }
                              window.setTimeout(() => setBackupNotice(null), 2200);
                            });
                          };
                          input.click();
                        }}
                      >
                        Import
                      </button>
                    </div>
                  </div>

                  <div className="topbar-settings__row">
                    <div className="topbar-settings__info">
                      <span className="topbar-settings__label">Pavilion Space</span>
                      <span className="topbar-settings__desc">Desktop Shell v0.1.0</span>
                    </div>
                    <button
                      type="button"
                      className="topbar-settings__action"
                      style={{ flex: "none", padding: "5px 10px" }}
                      onClick={restartPavilion}
                    >
                      Restart
                    </button>
                  </div>
                </div>
              )}

              <div className="topbar-settings__footer">
                <button
                  type="button"
                  className="topbar-settings__action"
                  onClick={() => {
                    resetPrefs();
                    if (!autohide) toggleAutohide();
                  }}
                >
                  Reset Default
                </button>
                <button
                  type="button"
                  className="topbar-settings__action is-danger"
                  onClick={quitPavilion}
                >
                  Keluar Pavilion
                </button>
              </div>
            </div>
          )}

          {openPanel === "tray" && (
            <div
              className="topbar-popover topbar-popover--right topbar-tray"
              style={rightPopoverStyle(256)}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="topbar-popover__header">
                <span>System Tray</span>
                <span className="topbar-monitor__sub">
                  {trayLoading ? "Loading..." : `${trayItems.length} apps`}
                </span>
              </div>

              {trayLoading ? (
                <div className="topbar-tray__empty">Memindai aplikasi latar belakang...</div>
              ) : trayItems.length === 0 ? (
                <div className="topbar-tray__empty">Tidak ada ikon tray aktif</div>
              ) : (
                <div className="topbar-tray__grid">
                  {trayItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={`topbar-tray__tile${selectedTray?.id === item.id ? " is-selected" : ""}`}
                      title={`${item.label} (Klik kiri: Buka • Klik kanan: Opsi)`}
                      onMouseEnter={() => setHoveredTray(item.label)}
                      onMouseLeave={() => setHoveredTray(null)}
                      onClick={() => {
                        setOpenPanel(null);
                        void activateTrayItem(item.pid, item.exePath);
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        setSelectedTray(item);
                      }}
                    >
                      {item.icon ? (
                        <img src={item.icon} alt={item.label} className="topbar-tray__icon" draggable={false} />
                      ) : (
                        <span className="topbar-tray__fallback">
                          {item.label.slice(0, 1).toUpperCase()}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}

              {selectedTray && (
                <div className="topbar-tray__ctx">
                  <span className="topbar-tray__ctx-name" title={selectedTray.label}>
                    {selectedTray.label}
                  </span>
                  <div className="topbar-tray__ctx-actions">
                    <button
                      type="button"
                      className="topbar-tray__ctx-btn"
                      onClick={() => {
                        const target = selectedTray;
                        setOpenPanel(null);
                        void activateTrayItem(target.pid, target.exePath);
                      }}
                    >
                      Open
                    </button>
                    <button
                      type="button"
                      className="topbar-tray__ctx-btn is-danger"
                      onClick={() => {
                        const target = selectedTray;
                        setSelectedTray(null);
                        void quitTrayItem(target.pid).then((ok) => {
                          if (ok) {
                            setTrayItems((prev) => prev.filter((t) => t.pid !== target.pid));
                          }
                        });
                      }}
                    >
                      Quit
                    </button>
                  </div>
                </div>
              )}

              <div className="topbar-tray__footer">
                <span className="topbar-tray__hover" title={hoveredTray ?? ""}>
                  {hoveredTray ?? "Klik kanan ikon untuk Quit"}
                </span>
                <button
                  type="button"
                  className="topbar-tray__native-btn"
                  title="Buka System Tray bawaan Windows (USB Eject, dll.)"
                  onClick={() => {
                    setOpenPanel(null);
                    openNativeTray();
                  }}
                >
                  Win Tray
                </button>
              </div>
            </div>
          )}

          {openPanel === "calendar" && (
            <div
              className="topbar-popover topbar-popover--right topbar-calendar"
              style={rightPopoverStyle(244)}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="topbar-calendar__nav">
                <button
                  type="button"
                  className="topbar-popover__mini-btn"
                  aria-label="Bulan sebelumnya"
                  onClick={() => shiftMonth(-1)}
                >
                  <ChevronLeft size={14} strokeWidth={2.2} />
                </button>
                <button
                  type="button"
                  className="topbar-calendar__title"
                  title="Kembali ke hari ini"
                  onClick={resetToToday}
                >
                  {calendarLabel}
                </button>
                <button
                  type="button"
                  className="topbar-popover__mini-btn"
                  aria-label="Bulan berikutnya"
                  onClick={() => shiftMonth(1)}
                >
                  <ChevronRight size={14} strokeWidth={2.2} />
                </button>
              </div>

              <div className="topbar-calendar__grid">
                {WEEKDAYS.map((wd) => (
                  <span key={wd} className="topbar-calendar__wd">
                    {wd}
                  </span>
                ))}
                {calendarCells.map((cell, idx) => {
                  const isToday =
                    cell.offset === 0 &&
                    cell.day === now.getDate() &&
                    calMonth.month === now.getMonth() &&
                    calMonth.year === now.getFullYear();
                  return (
                    <span
                      key={`${cell.offset}-${cell.day}-${idx}`}
                      className={`topbar-calendar__day${cell.offset !== 0 ? " is-muted" : ""}${
                        isToday ? " is-today" : ""
                      }`}
                    >
                      {cell.day}
                    </span>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
