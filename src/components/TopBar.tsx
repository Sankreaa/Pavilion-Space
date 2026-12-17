import { useEffect, useMemo, useState } from "react";
import {
  ArrowDownUp,
  BatteryCharging,
  BatteryFull,
  BatteryLow,
  BatteryMedium,
  Bluetooth,
  Check,
  ChevronLeft,
  ChevronRight,
  Cpu,
  HardDrive,
  Lock,
  Mic,
  Monitor,
  Music,
  PanelBottom,
  Pause,
  Play,
  Power,
  Rocket,
  Settings,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Volume1,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from "lucide-react";
import { useClock } from "../hooks/useClock";
import {
  formatBytes,
  formatSpeed,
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
  | "calendar";

const MENUS = ["File", "Edit", "View", "Apps"] as const;
const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"] as const;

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

export function TopBar() {
  const { date, time } = useClock();
  const stats = useNetworkStats();
  const status = useSystemStatus();
  const media = useMediaInfo();
  const activeApp = useActiveWindowTitle();

  const [openPanel, setOpenPanel] = useState<OpenPanel>(null);
  const [autohide, setAutohide] = useState(true);
  const [autostart, setAutostartState] = useState(false);

  const monitor = useSystemMonitor(openPanel === "monitor");

  const now = new Date();
  const [calMonth, setCalMonth] = useState(() => ({
    year: now.getFullYear(),
    month: now.getMonth(),
  }));

  useEffect(() => {
    void getAutohideDock().then(setAutohide);
    void getAutostart().then(setAutostartState);
  }, []);

  useEffect(() => {
    setTopbarExpanded(openPanel !== null);
  }, [openPanel]);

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

  const togglePanel = (panel: Exclude<OpenPanel, null>) => {
    if (panel === "calendar" && openPanel !== "calendar") {
      const today = new Date();
      setCalMonth({ year: today.getFullYear(), month: today.getMonth() });
    }
    setOpenPanel((cur) => (cur === panel ? null : panel));
  };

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
                onClick={() => togglePanel(menu)}
              >
                {menu}
              </button>
            ))}
          </nav>
        </div>

        <div className="topbar__center">
          {media && (
            <button
              type="button"
              className={`topbar__media${openPanel === "media" ? " is-active" : ""}${
                media.playing ? " is-playing" : ""
              }`}
              title={media.artist ? `${media.title} — ${media.artist}` : media.title}
              onClick={() => togglePanel("media")}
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
          <button
            type="button"
            className={`topbar__icon-btn topbar__net${openPanel === "monitor" ? " is-active" : ""}`}
            title="System Monitor (CPU, RAM & Jaringan)"
            onClick={() => togglePanel("monitor")}
          >
            <ArrowDownUp size={12} strokeWidth={2.2} />
            <span>{formatSpeed(stats.downBps + stats.upBps)}</span>
            <span className="topbar__sigma">Σ</span>
            <span>{formatBytes(stats.totalBytes)}</span>
          </button>
          <Mic size={13} strokeWidth={2.2} className="topbar__mic" aria-label="Mic aktif" />
          <button
            type="button"
            className={`topbar__icon-btn${openPanel === "wifi" ? " is-active" : ""}`}
            aria-label="Wi-Fi"
            title={status.wifiSsid ? `Wi-Fi: ${status.wifiSsid}` : "Wi-Fi"}
            onClick={() => togglePanel("wifi")}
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
            onClick={() => togglePanel("volume")}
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
            className={`topbar__icon-btn${openPanel === "control" ? " is-active" : ""}`}
            aria-label="Control Center"
            title="Control Center"
            onClick={() => togglePanel("control")}
          >
            <SlidersHorizontal size={13.5} strokeWidth={2.2} />
          </button>
          <button
            type="button"
            className={`topbar__icon-btn topbar__clock-btn${
              openPanel === "calendar" ? " is-active" : ""
            }`}
            title="Buka Kalender"
            onClick={() => togglePanel("calendar")}
          >
            <span className="topbar__date">{date}</span>
            <span className="topbar__time">{time}</span>
          </button>
        </div>
      </header>

      {openPanel && (
        <div className="topbar-backdrop" onClick={() => setOpenPanel(null)}>
          {openPanel === "File" && (
            <div
              className="topbar-popover topbar-popover--left"
              style={{ left: 112 }}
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
              style={{ left: 150 }}
              onClick={(e) => e.stopPropagation()}
            >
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
              style={{ left: 190 }}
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
            </div>
          )}

          {openPanel === "Apps" && (
            <div
              className="topbar-popover topbar-popover--left"
              style={{ left: 235 }}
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
              style={{ right: 200, width: 256 }}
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
              style={{ right: 130, width: 220 }}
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
              style={{ right: 175, width: 220 }}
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
              style={{ right: 12, width: 286 }}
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
              </div>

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

          {openPanel === "calendar" && (
            <div
              className="topbar-popover topbar-popover--right topbar-calendar"
              style={{ right: 12, width: 244 }}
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
