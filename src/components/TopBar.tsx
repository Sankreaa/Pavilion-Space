import { ArrowDownUp, BatteryFull, Mic, Power, Volume2, Wifi } from "lucide-react";
import { useClock } from "../hooks/useClock";
import {
  formatBytes,
  formatSpeed,
  quitPavilion,
  useActiveWindowTitle,
  useNetworkStats,
} from "../hooks/useSystem";

const MENUS = ["File", "Edit", "View", "Apps"] as const;

export function TopBar() {
  const { date, time } = useClock();
  const stats = useNetworkStats();
  const activeApp = useActiveWindowTitle();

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
        <Volume2 size={14} strokeWidth={2.2} aria-label="Volume" />
        <BatteryFull size={15} strokeWidth={2.2} aria-label="Baterai" />
        <span className="topbar__date">{date}</span>
        <span className="topbar__time">{time}</span>
      </div>
    </header>
  );
}
