import { useEffect, useState } from "react";
import { ambientAudio, playFocusChime, type AmbientSoundId } from "../utils/ambientAudio";

export type FocusMode = "pomodoro" | "timer" | "stopwatch";
export type PomodoroPhase = "focus" | "short" | "long";

interface SavedFocusConfig {
  focusMin: number;
  shortMin: number;
  longMin: number;
  timerMin: number;
  ambientSound: AmbientSoundId;
  ambientVolume: number;
  autoAmbient: boolean;
}

const FOCUS_KEY = "pavilion_focus_v1";
const DEFAULT_CFG: SavedFocusConfig = {
  focusMin: 25,
  shortMin: 5,
  longMin: 15,
  timerMin: 10,
  ambientSound: "rain",
  ambientVolume: 45,
  autoAmbient: true,
};

function loadConfig(): SavedFocusConfig {
  try {
    const raw = window.localStorage.getItem(FOCUS_KEY);
    if (!raw) return DEFAULT_CFG;
    const p = JSON.parse(raw) as Partial<SavedFocusConfig>;
    return {
      focusMin: typeof p.focusMin === "number" ? Math.max(1, Math.min(120, Math.round(p.focusMin))) : 25,
      shortMin: typeof p.shortMin === "number" ? Math.max(1, Math.min(60, Math.round(p.shortMin))) : 5,
      longMin: typeof p.longMin === "number" ? Math.max(1, Math.min(60, Math.round(p.longMin))) : 15,
      timerMin: typeof p.timerMin === "number" ? Math.max(1, Math.min(180, Math.round(p.timerMin))) : 10,
      ambientSound: p.ambientSound ?? "rain",
      ambientVolume: typeof p.ambientVolume === "number" ? Math.max(0, Math.min(100, Math.round(p.ambientVolume))) : 45,
      autoAmbient: typeof p.autoAmbient === "boolean" ? p.autoAmbient : true,
    };
  } catch {
    return DEFAULT_CFG;
  }
}

export function formatTimerClock(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

export function useFocusTimer() {
  const [cfg, setCfg] = useState<SavedFocusConfig>(loadConfig);
  const [mode, setMode] = useState<FocusMode>("pomodoro");
  const [phase, setPhase] = useState<PomodoroPhase>("focus");
  const [running, setRunning] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(() => loadConfig().focusMin * 60);
  const [stopwatchSec, setStopwatchSec] = useState(0);
  const [laps, setLaps] = useState<number[]>([]);
  const [sessions, setSessions] = useState(0);
  const [ambientPlaying, setAmbientPlaying] = useState(false);

  const patchCfg = (patch: Partial<SavedFocusConfig>) => {
    setCfg((prev) => {
      const next = { ...prev, ...patch };
      try { window.localStorage.setItem(FOCUS_KEY, JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  };

  useEffect(() => {
    if (ambientPlaying && cfg.ambientSound !== "off") {
      ambientAudio.play(cfg.ambientSound, cfg.ambientVolume / 100);
    } else {
      ambientAudio.stop();
    }
  }, [ambientPlaying, cfg.ambientSound]);

  useEffect(() => {
    ambientAudio.setVolume(cfg.ambientVolume / 100);
  }, [cfg.ambientVolume]);

  useEffect(() => () => ambientAudio.stop(), []);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      if (mode === "stopwatch") {
        setStopwatchSec((s) => s + 1);
        return;
      }
      setSecondsLeft((prev) => {
        if (prev > 1) return prev - 1;
        playFocusChime();
        if (mode === "pomodoro") {
          if (phase === "focus") {
            const nextSessions = sessions + 1;
            setSessions(nextSessions);
            const nextPhase: PomodoroPhase = nextSessions % 4 === 0 ? "long" : "short";
            setPhase(nextPhase);
            if (cfg.autoAmbient) setAmbientPlaying(false);
            setRunning(false);
            return (nextPhase === "long" ? cfg.longMin : cfg.shortMin) * 60;
          } else {
            setPhase("focus");
            setRunning(false);
            return cfg.focusMin * 60;
          }
        } else {
          setRunning(false);
          if (cfg.autoAmbient) setAmbientPlaying(false);
          return 0;
        }
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, mode, phase, sessions, cfg.focusMin, cfg.shortMin, cfg.longMin, cfg.autoAmbient]);

  const switchMode = (nextMode: FocusMode) => {
    setRunning(false);
    setMode(nextMode);
    if (nextMode === "pomodoro") {
      const mins = phase === "focus" ? cfg.focusMin : phase === "short" ? cfg.shortMin : cfg.longMin;
      setSecondsLeft(mins * 60);
    } else if (nextMode === "timer") {
      setSecondsLeft(cfg.timerMin * 60);
    }
  };

  const selectPhase = (nextPhase: PomodoroPhase) => {
    setRunning(false);
    setPhase(nextPhase);
    const mins = nextPhase === "focus" ? cfg.focusMin : nextPhase === "short" ? cfg.shortMin : cfg.longMin;
    setSecondsLeft(mins * 60);
    if (cfg.autoAmbient && nextPhase !== "focus") setAmbientPlaying(false);
  };

  const toggleRun = () => {
    setRunning((prev) => {
      const next = !prev;
      if (next && mode === "timer" && secondsLeft <= 0) setSecondsLeft(cfg.timerMin * 60);
      if (cfg.autoAmbient && cfg.ambientSound !== "off") {
        if (next && (mode !== "pomodoro" || phase === "focus")) setAmbientPlaying(true);
        else if (!next) setAmbientPlaying(false);
      }
      return next;
    });
  };

  const resetCurrent = () => {
    setRunning(false);
    if (cfg.autoAmbient) setAmbientPlaying(false);
    if (mode === "stopwatch") { setStopwatchSec(0); setLaps([]); }
    else if (mode === "pomodoro") {
      const mins = phase === "focus" ? cfg.focusMin : phase === "short" ? cfg.shortMin : cfg.longMin;
      setSecondsLeft(mins * 60);
    } else setSecondsLeft(cfg.timerMin * 60);
  };

  const addLap = () => {
    if (mode !== "stopwatch" || stopwatchSec === 0) return;
    setLaps((prev) => [stopwatchSec, ...prev].slice(0, 6));
  };

  const setTimerPreset = (minutes: number) => {
    setRunning(false);
    patchCfg({ timerMin: minutes });
    setSecondsLeft(minutes * 60);
  };

  const setPomodoroMinutes = (target: PomodoroPhase, minutes: number) => {
    const clamped = Math.max(1, Math.min(120, Math.round(minutes)));
    if (target === "focus") patchCfg({ focusMin: clamped });
    else if (target === "short") patchCfg({ shortMin: clamped });
    else patchCfg({ longMin: clamped });
    if (mode === "pomodoro" && phase === target && !running) setSecondsLeft(clamped * 60);
  };

  const selectAmbient = (sound: AmbientSoundId) => {
    patchCfg({ ambientSound: sound });
    setAmbientPlaying(sound !== "off");
  };

  const displaySec = mode === "stopwatch" ? stopwatchSec : secondsLeft;
  const pillActive = running || ambientPlaying;
  const pillText = formatTimerClock(displaySec);

  return {
    cfg, mode, phase, running, displaySec, laps, sessions, ambientPlaying, pillActive, pillText,
    switchMode, selectPhase, toggleRun, resetCurrent, addLap, setTimerPreset, setPomodoroMinutes,
    selectAmbient,
    setAmbientVolume: (v: number) => patchCfg({ ambientVolume: v }),
    toggleAutoAmbient: () => patchCfg({ autoAmbient: !cfg.autoAmbient }),
  };
}