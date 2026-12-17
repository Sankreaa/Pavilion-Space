import {
  ArrowDownUp,
  BatteryCharging,
  BatteryFull,
  BatteryLow,
  BatteryMedium,
  Mic,
  Power,
  Volume1,
  Volume2,
  VolumeX,
  Wifi,
} from "lucide-react";
import { useClock } from "../hooks/useClock";
import {
  formatBytes,
  formatSpeed,
  quitPavilion,
  toggleMute,
  useActiveWindowTitle,
  useNetworkStats,
  useSystemStatus,
} from "../hooks/useSystem";

const MENUS = ["File", "Edit", "View", "Apps"] as const;

export function TopBar() {
  const { date, time } = useClock();
  const stats = useNetworkStats();
  const status = useSystemStatus();
  const activeApp = useActiveWindowTitle();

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
    if (status.batteryCharging) {
      return <BatteryCharging size={15} strokeWidth={2.2} />;
    }
    if (pct <= 20) {
      return <BatteryLow size={15} strokeWidth={2.2} />;
    }
    if (pct <= 65) {
      return <BatteryMedium size={15} strokeWidth={2.2} />;
    }
    return <BatteryFull size={15} strokeWidth={2.2} />;
  };

  return (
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
            <button key={menu} type="button" className="topbar__menu">
              {menu}
            </button>
          ))}
        </nav>
      </div>

      <div className="topbar__center" />

      <div className="topbar__right">
        <span className="topbar__rec" aria-hidden="true" />
        <span
          className="topbar__net"
          title="Kecepatan jaringan dan pemakaian total"
        >
          <ArrowDownUp size={12} strokeWidth={2.2} />
          <span>{formatSpeed(stats.downBps + stats.upBps)}</span>
          <span className="topbar__sigma">Σ</span>
          <span>{formatBytes(stats.totalBytes)}</span>
        </span>
        <Mic size={13} strokeWidth={2.2} className="topbar__mic" aria-label="Mic aktif" />
        <Wifi size={14} strokeWidth={2.2} aria-label="Wi-Fi" />
        <button
          type="button"
          onClick={toggleMute}
          aria-label={status.muted ? "Volume dibisukan" : `Volume ${status.volumePercent}%`}
          title={
            status.muted
              ? "Dibisukan (klik untuk bunyikan)"
              : `Volume ${status.volumePercent}% (klik untuk bisukan)`
          }
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 4,
            padding: 0,
            border: 0,
            background: "transparent",
            color: "inherit",
            font: "inherit",
            cursor: "pointer",
          }}
        >
          {renderVolumeIcon()}
          <span>{status.muted ? "Mute" : `${status.volumePercent}%`}</span>
        </button>
        {status.batteryPercent !== null && (
          <span
            title={
              status.batteryCharging
                ? `Baterai ${status.batteryPercent}% (Mengisi daya)`
                : `Baterai ${status.batteryPercent}%`
            }
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
            }}
          >
            {renderBatteryIcon()}
            <span>{status.batteryPercent}%</span>
          </span>
        )}
        <span className="topbar__date">{date}</span>
        <span className="topbar__time">{time}</span>
      </div>
    </header>
  );
}
