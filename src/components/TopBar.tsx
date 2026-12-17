import { useEffect, useState } from "react";
import {
  ArrowDownUp,
  BatteryCharging,
  BatteryFull,
  BatteryLow,
  BatteryMedium,
  Check,
  Mic,
  Power,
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
  setAutohideDock,
  setAutostart,
  setTopbarExpanded,
  setVolume,
  toggleMute,
  useActiveWindowTitle,
  useNetworkStats,
  useSystemStatus,
} from "../hooks/useSystem";

type OpenPanel = null | "File" | "Edit" | "View" | "Apps" | "volume" | "wifi";
const MENUS = ["File", "Edit", "View", "Apps"] as const;

export function TopBar() {
  const { date, time } = useClock();
  const stats = useNetworkStats();
  const status = useSystemStatus();
  const activeApp = useActiveWindowTitle();

  const [openPanel, setOpenPanel] = useState<OpenPanel>(null);
  const [autohide, setAutohide] = useState(true);
  const [autostart, setAutostartState] = useState(false);

  useEffect(() => {
    void getAutohideDock().then(setAutohide);
    void getAutostart().then(setAutostartState);
  }, []);

  useEffect(() => {
    setTopbarExpanded(openPanel !== null);
  }, [openPanel]);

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

  const togglePanel = (panel: Exclude<OpenPanel, null>) => {
    setOpenPanel((cur) => (cur === panel ? null : panel));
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

        <div className="topbar__center" />

        <div className="topbar__right">
          <span className="topbar__rec" aria-hidden="true" />
          <span className="topbar__net" title="Kecepatan jaringan dan pemakaian total">
            <ArrowDownUp size={12} strokeWidth={2.2} />
            <span>{formatSpeed(stats.downBps + stats.upBps)}</span>
            <span className="topbar__sigma">Σ</span>
            <span>{formatBytes(stats.totalBytes)}</span>
          </span>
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
          <span className="topbar__date">{date}</span>
          <span className="topbar__time">{time}</span>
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
              <button
                type="button"
                className="topbar-popover__item"
                onClick={() => {
                  const next = !autohide;
                  setAutohide(next);
                  void setAutohideDock(next);
                }}
              >
                <span>Auto-Hide Dock</span>
                {autohide && <Check size={13} />}
              </button>
              <button
                type="button"
                className="topbar-popover__item"
                onClick={() => {
                  const next = !autostart;
                  void setAutostart(next).then(setAutostartState);
                }}
              >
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

          {openPanel === "volume" && (
            <div
              className="topbar-popover topbar-popover--right"
              style={{ right: 110, width: 220 }}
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
              style={{ right: 155, width: 220 }}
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
        </div>
      )}
    </div>
  );
}
