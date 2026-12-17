import { useEffect, useState } from "react";

export interface ClockValue {
  date: string;
  time: string;
}

function readClock(): ClockValue {
  const now = new Date();
  return {
    date: now.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
    time: now.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }),
  };
}

export function useClock(): ClockValue {
  const [clock, setClock] = useState<ClockValue>(readClock);

  useEffect(() => {
    const id = window.setInterval(() => setClock(readClock()), 1000);
    return () => window.clearInterval(id);
  }, []);

  return clock;
}
