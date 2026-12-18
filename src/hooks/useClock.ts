import { useEffect, useState } from "react";
import { LANG_LOCALE, type PavilionLang } from "../i18n/translations";

export interface ClockValue {
  date: string;
  time: string;
}

function readClock(
  hour24: boolean,
  lang: PavilionLang,
  showSeconds: boolean,
  showWeekday: boolean,
): ClockValue {
  const now = new Date();
  const locale = LANG_LOCALE[lang] ?? "en-US";
  return {
    date: now.toLocaleDateString(locale, {
      ...(showWeekday ? { weekday: "short" as const } : {}),
      month: "short",
      day: "numeric",
    }),
    time: now.toLocaleTimeString(locale, {
      hour: hour24 ? "2-digit" : "numeric",
      minute: "2-digit",
      ...(showSeconds ? { second: "2-digit" as const } : {}),
      hour12: !hour24,
    }),
  };
}

export function useClock(
  hour24 = false,
  lang: PavilionLang = "en",
  showSeconds = false,
  showWeekday = false,
): ClockValue {
  const [clock, setClock] = useState<ClockValue>(() =>
    readClock(hour24, lang, showSeconds, showWeekday),
  );

  useEffect(() => {
    let timerId: number | null = null;
    let intervalId: number | null = null;

    const update = () => {
      const next = readClock(hour24, lang, showSeconds, showWeekday);
      setClock((prev) => (prev.time === next.time && prev.date === next.date ? prev : next));
    };

    const scheduleNextMinute = () => {
      const now = new Date();
      const msUntilNextMinute = 60_000 - (now.getSeconds() * 1000 + now.getMilliseconds()) + 40;
      timerId = window.setTimeout(() => {
        update();
        scheduleNextMinute();
      }, msUntilNextMinute);
    };

    update();
    if (showSeconds) {
      intervalId = window.setInterval(update, 1000);
    } else {
      scheduleNextMinute();
    }

    const onVisibility = () => {
      if (!document.hidden) update();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
      if (intervalId !== null) window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [hour24, lang, showSeconds, showWeekday]);

  return clock;
}
