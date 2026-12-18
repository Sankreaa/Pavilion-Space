import { useEffect, useState } from "react";

export interface ClockValue {
  date: string;
  time: string;
}

function readClock(hour24: boolean): ClockValue {
  const now = new Date();
  return {
    date: now.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
    time: now.toLocaleTimeString("en-US", {
      hour: hour24 ? "2-digit" : "numeric",
      minute: "2-digit",
      hour12: !hour24,
    }),
  };
}

export function useClock(hour24 = false): ClockValue {
  const [clock, setClock] = useState<ClockValue>(() => readClock(hour24));

  useEffect(() => {
    setClock(readClock(hour24));
    const id = window.setInterval(() => {
      const next = readClock(hour24);
      setClock((prev) => (prev.time === next.time && prev.date === next.date ? prev : next));
    }, 1000);
    return () => window.clearInterval(id);
  }, [hour24]);

  return clock;
}
