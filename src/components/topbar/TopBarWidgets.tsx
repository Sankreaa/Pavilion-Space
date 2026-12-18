import { memo, type MouseEvent } from "react";
import { ArrowDownUp } from "lucide-react";
import { useClock } from "../../hooks/useClock";
import { useNetworkStats } from "../../hooks/useSystem";
import type { PavilionLang } from "../../i18n/translations";

function formatSpeed(bps: number): string {
  if (bps < 1024) return `${Math.round(bps)} B/s`;
  if (bps < 1024 * 1024) return `${(bps / 1024).toFixed(0)} KB/s`;
  return `${(bps / (1024 * 1024)).toFixed(1)} MB/s`;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export const TopBarNetworkButton = memo(function TopBarNetworkButton({
  active,
  title,
  onClick,
}: {
  active: boolean;
  title: string;
  onClick: (e: MouseEvent<HTMLButtonElement>) => void;
}) {
  const stats = useNetworkStats();
  return (
    <button
      type="button"
      className={`topbar__icon-btn topbar__net${active ? " is-active" : ""}`}
      title={title}
      onClick={onClick}
    >
      <ArrowDownUp size={12} strokeWidth={2.2} />
      <span>{formatSpeed(stats.downBps + stats.upBps)}</span>
      <span className="topbar__sigma">Σ</span>
      <span>{formatBytes(stats.totalBytes)}</span>
    </button>
  );
});

export const SystemMonitorNetworkSub = memo(function SystemMonitorNetworkSub() {
  const stats = useNetworkStats();
  return (
    <span className="topbar-monitor__sub">
      ↓ {formatSpeed(stats.downBps)} · ↑ {formatSpeed(stats.upBps)}
    </span>
  );
});

export const TopBarClockDisplay = memo(function TopBarClockDisplay({
  hour24,
  language,
  showDate,
  showSeconds,
  showWeekday,
}: {
  hour24: boolean;
  language: PavilionLang;
  showDate: boolean;
  showSeconds: boolean;
  showWeekday: boolean;
}) {
  const { date, time } = useClock(hour24, language, showSeconds, showWeekday);
  return (
    <>
      {showDate && <span className="topbar__date">{date}</span>}
      <span className="topbar__time">{time}</span>
    </>
  );
});
