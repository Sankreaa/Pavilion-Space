import { type MouseEvent, useCallback, useEffect, useMemo, useState } from "react";
import {
  BatteryCharging,
  BatteryFull,
  BatteryLow,
  BatteryMedium,
  Bell,
  Bluetooth,
  Coffee,
  Plus,
  Briefcase,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Cpu,
  HardDrive,
  LayoutGrid,
  Lock,
  Mic,
  MicOff,
  Minus,
  Copy,
  Square,
  X,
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
  Clipboard,
  Sparkles,
  StickyNote,
  Trash2,
  Flag,
  Gamepad2,
  GraduationCap,
  RotateCcw,
  Sun,
  Timer,
  Volume1,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from "lucide-react";
import {
  SystemMonitorNetworkSub,
  TopBarClockDisplay,
  TopBarNetworkButton,
} from "./TopBarWidgets";
import { formatTimerClock, useFocusTimer } from "../../hooks/useFocusTimer";
import { AMBIENT_SOUNDS, type AmbientSoundId } from "../../utils/ambientAudio";
import { getTranslations, LANG_LOCALE } from "../../i18n/translations";
import { getJpStrings } from "../../i18n/japaneseI18n";
import { JP_SETTINGS_KEY, loadJpSettings, saveJpSettings, type JpSettings } from "../../data/japaneseData";
import {
  formatBytes,
  activateTrayItem,
  getTrayItems,
  openNativeTray,
  getBrightness,
  launchFilePath,
  openClipboardHistory,
  openNotifications,
  openJapaneseQuizWindow,
  openJapaneseWindow,
  openMoodboardWindow,
  openSettingsWindow,
  quitTrayItem,
  searchSpotlightApps,
  setBrightness,
  toggleMicMute,
  type SpotlightApp,
  type TrayItem,
  getAutohideDock,
  getAutostart,
  getKeepAwake,
  setKeepAwake,
  launchDockApp,
  quitPavilion,
  sendMediaControl,
  setAutohideDock,
  setAutostart,
  setTopbarExpanded,
  setVolume,
  toggleMute,
  useActiveWindowIcon,
  useActiveWindowTitle,
  useMediaInfo,
  useSystemMonitor,
  getAudioOutputs,
  setAudioOutput,
  type AudioOutputDevice,
  setDockShowDelayMs,
  setDockFollowCursor,
  setWinKeyHookEnabled,
  exportPavilionBackup,
  setGenieDurationMs,
  setGenieEnabled,
  listAppAudioSessions,
  setAppAudioVolume,
  toggleAppAudioMute,
  trimMemoryNow,
  cleanSystemRam,
  controlActiveWindow,
  setAutohideTopbarTabbed,
  setMergeTitlebarEnabled,
  setSpotlightHotkey,
  setCustomTitlebarTuckConfig,
  setTitlebarExcludedApps,
  useActiveWindowState,
  useSpotlightHotkey,
  useWorkspaceMode,
  type AppAudioSession,
  type WorkspaceMode,
  isPrimaryTopbarWindow,
  usePavilionPrefs,
  useSystemStatus,
} from "../../hooks/useSystem";

type OpenPanel =
  | null
  | "media"
  | "monitor"
  | "volume"
  | "wifi"
  | "control"
  | "spotlight"
  | "focus"
  | "tray"
  | "note"
  | "calendar";

interface AnchorRect {
  left: number;
  right: number;
}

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


interface ColorPreview {
  hex: string;
  rgb: string;
}

function evalColorPreview(input: string): ColorPreview | null {
  const m = input.trim().match(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/);
  if (!m) return null;
  let raw = m[1].toUpperCase();
  if (raw.length === 3) {
    raw = raw.split("").map((c) => c + c).join("");
  }
  const r = parseInt(raw.slice(0, 2), 16);
  const g = parseInt(raw.slice(2, 4), 16);
  const b = parseInt(raw.slice(4, 6), 16);
  return { hex: "#" + raw, rgb: "rgb(" + r + ", " + g + ", " + b + ")" };
}

interface UnitConvertResult {
  expr: string;
  result: string;
}

const LENGTH_TO_M: Record<string, number> = {
  km: 1000, m: 1, cm: 0.01, mm: 0.001,
  mi: 1609.344, ft: 0.3048, in: 0.0254, yd: 0.9144,
};

const WEIGHT_TO_G: Record<string, number> = {
  kg: 1000, g: 1, lb: 453.59237, lbs: 453.59237, oz: 28.349523,
};

const DATA_TO_BYTES: Record<string, number> = {
  b: 1, kb: 1024, mb: 1024 ** 2, gb: 1024 ** 3, tb: 1024 ** 4,
};

function formatConv(val: number): string {
  if (!Number.isFinite(val)) return "";
  if (Math.abs(val) >= 1000 || Number.isInteger(val)) return String(Number(val.toFixed(2)));
  return String(Number(val.toFixed(4)));
}

function evalUnitConvert(input: string): UnitConvertResult | null {
  const m = input.trim().toLowerCase().match(/^(-?d+(?:.d+)?)s*([a-z]+)s+(?:to|in|->)s+([a-z]+)$/);
  if (!m) return null;
  const value = Number(m[1]);
  const from = m[2];
  const to = m[3];
  if (!Number.isFinite(value)) return null;

  let out: number | null = null;
  if (from in LENGTH_TO_M && to in LENGTH_TO_M) {
    out = (value * LENGTH_TO_M[from]) / LENGTH_TO_M[to];
  } else if (from in WEIGHT_TO_G && to in WEIGHT_TO_G) {
    out = (value * WEIGHT_TO_G[from]) / WEIGHT_TO_G[to];
  } else if (from in DATA_TO_BYTES && to in DATA_TO_BYTES) {
    out = (value * DATA_TO_BYTES[from]) / DATA_TO_BYTES[to];
  } else if (["c", "f", "k"].includes(from) && ["c", "f", "k"].includes(to)) {
    const c = from === "c" ? value : from === "f" ? (value - 32) * (5 / 9) : value - 273.15;
    out = to === "c" ? c : to === "f" ? c * (9 / 5) + 32 : c + 273.15;
  }
  if (out === null) return null;
  return { expr: value + " " + from + " -> " + to, result: formatConv(out) + " " + to };
}

const QUICK_NOTE_KEY = "pavilion.quickNote.v1";
const QUICK_NOTES_MULTI_KEY = "pavilion.quickNotes.v2";

interface QuickNoteTab {
  id: string;
  text: string;
}

function loadQuickNotes(): QuickNoteTab[] {
  try {
    const raw = localStorage.getItem(QUICK_NOTES_MULTI_KEY);
    if (raw) {
      const arr = JSON.parse(raw) as QuickNoteTab[];
      if (Array.isArray(arr) && arr.length > 0) return arr;
    }
    const legacy = localStorage.getItem(QUICK_NOTE_KEY) ?? "";
    return [{ id: "n1", text: legacy }];
  } catch {
    return [{ id: "n1", text: "" }];
  }
}

function formatMediaTime(secs: number): string {
  const s = Math.max(0, Math.floor(secs));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? "0" : ""}${rem}`;
}

export function TopBar() {
  const [prefs, updatePrefs] = usePavilionPrefs();
  const t = useMemo(() => getTranslations(prefs.language), [prefs.language]);
  const focus = useFocusTimer();
  const jt = useMemo(() => getJpStrings(prefs.language), [prefs.language]);
  const isPrimaryTopbar = useMemo(() => isPrimaryTopbarWindow(), []);
  const [jpCfg, setJpCfg] = useState<JpSettings>(() => loadJpSettings());

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === JP_SETTINGS_KEY) setJpCfg(loadJpSettings());
      if (e.key === QUICK_NOTES_MULTI_KEY || e.key === QUICK_NOTE_KEY) setQuickNotes(loadQuickNotes());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    if (!isPrimaryTopbar || !jpCfg.enabled) return;
    const ms = Math.max(1, jpCfg.intervalMin) * 60_000;
    const id = window.setInterval(() => {
      openJapaneseQuizWindow(false, jpCfg.pauseFullscreen);
    }, ms);
    return () => window.clearInterval(id);
  }, [isPrimaryTopbar, jpCfg.enabled, jpCfg.intervalMin, jpCfg.pauseFullscreen]);
  const status = useSystemStatus();
  const media = useMediaInfo();
  const activeApp = useActiveWindowTitle();
  const activeAppIcon = useActiveWindowIcon();
  const winState = useActiveWindowState();
  const handleGlobalSpotlight = useCallback(() => {
    setAnchor({ left: window.innerWidth / 2 - 190, right: window.innerWidth / 2 + 190 });
    setOpenPanel((prev) => (prev === "spotlight" ? null : "spotlight"));
  }, []);
  useSpotlightHotkey(handleGlobalSpotlight);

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
  const [audioListOpen, setAudioListOpen] = useState(false);
  const [ramCleaning, setRamCleaning] = useState(false);
  const [ramCleanMsg, setRamCleanMsg] = useState<string | null>(null);

  const handleCleanRam = useCallback(async () => {
    if (ramCleaning) return;
    setRamCleaning(true);
    setRamCleanMsg(null);
    const res = await cleanSystemRam();
    setRamCleaning(false);
    if (res && res.freed_bytes > 0) {
      setRamCleanMsg(`${t.ramFreed} ${formatBytes(res.freed_bytes)}`);
    } else {
      setRamCleanMsg(t.trimRamDone);
    }
    window.setTimeout(() => setRamCleanMsg(null), 3200);
  }, [ramCleaning, t.ramFreed, t.trimRamDone]);
  const [appAudioSessions, setAppAudioSessions] = useState<AppAudioSession[]>([]);
  const [workspaceMode, setWorkspaceMode] = useWorkspaceMode();
  const [spotQuery, setSpotQuery] = useState("");
  const [spotResults, setSpotResults] = useState<SpotlightApp[]>([]);
  const [spotIdx, setSpotIdx] = useState(0);
  const [clipPreview, setClipPreview] = useState<string | null>(null);
  const [clipStatus, setClipStatus] = useState<"idle" | "empty" | "blocked">("idle");
  const [spotCopied, setSpotCopied] = useState<string | null>(null);
  const [keepAwake, setKeepAwakeState] = useState(false);
  const [quickNotes, setQuickNotes] = useState<QuickNoteTab[]>(() => loadQuickNotes());
  const [activeNoteId, setActiveNoteId] = useState<string>(() => loadQuickNotes()[0]?.id ?? "n1");
  const activeNoteObj = quickNotes.find((n) => n.id === activeNoteId) ?? quickNotes[0];
  const quickNote = activeNoteObj?.text ?? "";
  const [noteCopied, setNoteCopied] = useState(false);

  const persistNotes = useCallback((next: QuickNoteTab[]) => {
    setQuickNotes(next);
    try {
      localStorage.setItem(QUICK_NOTES_MULTI_KEY, JSON.stringify(next));
      localStorage.setItem(QUICK_NOTE_KEY, next[0]?.text ?? "");
    } catch {}
  }, []);

  const handleNoteChange = useCallback(
    (val: string) => {
      const targetId = activeNoteObj?.id ?? "n1";
      persistNotes(quickNotes.map((n) => (n.id === targetId ? { ...n, text: val } : n)));
    },
    [activeNoteObj?.id, persistNotes, quickNotes],
  );

  const handleAddNoteTab = useCallback(() => {
    const id = `n${Date.now().toString(36)}`;
    const next = [...quickNotes, { id, text: "" }];
    persistNotes(next);
    setActiveNoteId(id);
  }, [persistNotes, quickNotes]);

  const handleRemoveNoteTab = useCallback(
    (id: string) => {
      if (quickNotes.length <= 1) return;
      const next = quickNotes.filter((n) => n.id !== id);
      persistNotes(next);
      if (activeNoteId === id) setActiveNoteId(next[0].id);
    },
    [activeNoteId, persistNotes, quickNotes],
  );

  const toggleKeepAwake = useCallback(() => {
    void setKeepAwake(!keepAwake).then(setKeepAwakeState);
  }, [keepAwake]);
  const copyTextQuick = useCallback((text: string, tag: string) => {
    if (!navigator.clipboard?.writeText) return;
    void navigator.clipboard.writeText(text).then(() => {
      setSpotCopied(tag);
      window.setTimeout(() => setSpotCopied((c) => (c === tag ? null : c)), 1200);
    }).catch(() => {});
  }, []);
  const readClipboardPreview = useCallback(() => {
    if (!navigator.clipboard?.readText) {
      setClipPreview(null);
      setClipStatus("blocked");
      return;
    }
    void navigator.clipboard.readText().then((txt) => {
      if (!txt || !txt.trim()) {
        setClipPreview(null);
        setClipStatus("empty");
      } else {
        setClipPreview(txt.slice(0, 240));
        setClipStatus("idle");
      }
    }).catch(() => {
      setClipPreview(null);
      setClipStatus("blocked");
    });
  }, []);

  const monitor = useSystemMonitor(openPanel === "monitor");

  const now = new Date();
  const [calMonth, setCalMonth] = useState(() => ({
    year: now.getFullYear(),
    month: now.getMonth(),
  }));

  useEffect(() => {
    void getAutohideDock().then(setAutohide);
    void getAutostart().then(setAutostartState);
    if (!isPrimaryTopbar) return;
    setGenieEnabled(prefs.genieEnabled);
    setMergeTitlebarEnabled(prefs.mergeTitlebar);
    setAutohideTopbarTabbed(prefs.autohideTopbarTabbed);
    setSpotlightHotkey(prefs.spotlightHotkey);
    setTitlebarExcludedApps(prefs.titlebarExcludedApps);
    setCustomTitlebarTuckConfig(prefs.customTitlebarTuckEnabled, prefs.customTitlebarTuckApps, prefs.customTitlebarTuckHeight);
    setGenieDurationMs(prefs.genieDurationMs);
    setDockShowDelayMs(prefs.dockShowDelayMs);
    setDockFollowCursor(prefs.dockFollowCursor);
    setWinKeyHookEnabled(prefs.interceptWinKey);
  }, [isPrimaryTopbar]);

  useEffect(() => {
    if (!isPrimaryTopbar || !prefs.autoBackupDaily) return;
    const DAY_MS = 24 * 60 * 60 * 1000;
    const checkBackup = () => {
      if (Date.now() - prefs.lastBackupAt < DAY_MS) return;
      void exportPavilionBackup(prefs.backupDir)
        .then(() => updatePrefs({ lastBackupAt: Date.now() }))
        .catch(() => {});
    };
    const bootTimer = window.setTimeout(checkBackup, 5000);
    const interval = window.setInterval(checkBackup, 15 * 60 * 1000);
    return () => {
      window.clearTimeout(bootTimer);
      window.clearInterval(interval);
    };
  }, [isPrimaryTopbar, prefs.autoBackupDaily, prefs.backupDir, prefs.lastBackupAt, updatePrefs]);

  useEffect(() => {
    setTopbarExpanded(openPanel !== null);
    if (openPanel === "tray") {
      setSelectedTray(null);
      setHoveredTray(null);
      if (trayItems.length === 0) setTrayLoading(true);
      void getTrayItems().then((items) => {
        setTrayItems(items);
        setTrayLoading(false);
      });
    } else if (openPanel === "volume") {
      void listAppAudioSessions().then(setAppAudioSessions);
    } else if (openPanel === "control") {
      setAudioListOpen(false);
      void getKeepAwake().then(setKeepAwakeState);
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
    let cancelled = false;
    setSpotIdx(0);
    const tid = window.setTimeout(
      () => {
        void searchSpotlightApps(spotQuery).then((res) => {
          if (!cancelled) setSpotResults(res);
        });
      },
      spotQuery ? 60 : 0,
    );
    return () => {
      cancelled = true;
      window.clearTimeout(tid);
    };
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
      new Date(calMonth.year, calMonth.month, 1).toLocaleDateString(LANG_LOCALE[prefs.language], {
        month: "long",
        year: "numeric",
      }),
    [calMonth.year, calMonth.month, prefs.language],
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


  const applyWorkspaceMode = (next: WorkspaceMode) => {
    setWorkspaceMode(next);
    if (next === "gaming") {
      updatePrefs({ reduceMotion: true });
      void setGenieEnabled(false);
      const nextJp = { ...jpCfg, enabled: false };
      setJpCfg(nextJp);
      saveJpSettings(nextJp);
      focus.selectAmbient("off");
      trimMemoryNow();
    } else if (next === "study") {
      updatePrefs({ reduceMotion: false });
      void setGenieEnabled(true);
      const nextJp = { ...jpCfg, enabled: true };
      setJpCfg(nextJp);
      saveJpSettings(nextJp);
      focus.selectAmbient("rain");
    } else if (next === "work") {
      updatePrefs({ reduceMotion: false });
      void setGenieEnabled(true);
      const nextJp = { ...jpCfg, enabled: false };
      setJpCfg(nextJp);
      saveJpSettings(nextJp);
      if (!focus.running) {
        focus.switchMode("pomodoro");
      }
    } else {
      updatePrefs({ reduceMotion: false });
      void setGenieEnabled(true);
      focus.selectAmbient("off");
    }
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

  const ambientLabel = (id: AmbientSoundId) => {
    switch (id) {
      case "rain": return t.soundRain;
      case "waves": return t.soundWaves;
      case "fire": return t.soundFire;
      case "cafe": return t.soundCafe;
      case "white": return t.soundWhite;
      default: return t.soundOff;
    }
  };

  return (
    <div className="topbar-shell">
      <header className="topbar">
        <div className="topbar__left">
          <button
            type="button"
            className="topbar__power"
            aria-label="Power"
            title={t.quitPavilionTitle}
            onClick={quitPavilion}
          >
            <Power size={13} strokeWidth={2.4} />
          </button>
          {prefs.showActiveApp && (
            <span className="topbar__app-wrap" title={activeApp}>
              {activeAppIcon && activeApp !== "Desktop" && (
                <img
                  className="topbar__app-icon"
                  src={activeAppIcon}
                  alt=""
                  draggable={false}
                />
              )}
              <span className="topbar__app">{activeApp}</span>
            </span>
          )}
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
              {media.thumbnail ? (
                <img
                  src={media.thumbnail}
                  alt=""
                  className="topbar__media-thumb"
                  draggable={false}
                />
              ) : (
                <Music size={12} strokeWidth={2.3} className="topbar__media-icon" />
              )}
              <span className="topbar__media-text">
                {media.title}
                {media.artist ? ` — ${media.artist}` : ""}
              </span>
            </button>
          )}
        </div>

        <div className="topbar__right">
          <TopBarNetworkButton
            active={openPanel === "monitor"}
            title={t.systemMonitorTitle}
            onClick={(e) => togglePanel("monitor", e)}
          />
          {status.micMuted && (
            <button
              type="button"
              className="topbar__icon-btn topbar__mic-btn is-muted"
              aria-label={t.micMutedAria}
              title={t.unmuteMic}
              onClick={() => toggleMicMute()}
            >
              <MicOff size={13} strokeWidth={2.2} />
            </button>
          )}
          {focus.pillActive && (
            <button
              type="button"
              className={`topbar__icon-btn topbar__focus-pill${openPanel === "focus" ? " is-active" : ""} is-running`}
              aria-label={t.focus}
              title={t.focusTitle}
              onClick={(e) => togglePanel("focus", e)}
            >
              <span className="topbar__focus-dot" aria-hidden="true" />
              <span className="topbar__focus-time">{focus.pillText}</span>
            </button>
          )}
          {status.batteryPercent !== null && (
            <span
              className="topbar__stat"
              title={`${status.batteryPercent}%${status.batteryCharging ? " (Charging)" : ""}`}
            >
              {renderBatteryIcon()}
              <span>{status.batteryPercent}%</span>
            </span>
          )}
          <button
            type="button"
            className={`topbar__icon-btn${openPanel === "spotlight" ? " is-active" : ""}`}
            aria-label={t.spotlightTitle}
            title={t.spotlightTitle}
            onClick={(e) => togglePanel("spotlight", e)}
          >
            <Search size={13.5} strokeWidth={2.2} />
          </button>
          <button
            type="button"
            className={`topbar__icon-btn topbar__tray-btn${openPanel === "tray" ? " is-active" : ""}`}
            aria-label={t.trayTitle}
            title={t.trayTitle}
            onClick={(e) => togglePanel("tray", e)}
          >
            <ChevronUp size={14} strokeWidth={2.3} />
          </button>
          {prefs.showWorkspacePill && workspaceMode !== "default" && (
            <button
              type="button"
              className={`topbar__icon-btn topbar__mode-pill is-${workspaceMode}`}
              title={t.workspaceMode}
              onClick={(e) => togglePanel("control", e)}
            >
              {workspaceMode === "work" ? (
                <Briefcase size={12.5} strokeWidth={2.2} />
              ) : workspaceMode === "gaming" ? (
                <Gamepad2 size={13} strokeWidth={2.2} />
              ) : (
                <GraduationCap size={13} strokeWidth={2.2} />
              )}
              <span>
                {workspaceMode === "work"
                  ? t.modeWork
                  : workspaceMode === "gaming"
                    ? t.modeGaming
                    : t.modeStudy}
              </span>
            </button>
          )}
          <button
            type="button"
            className={`topbar__icon-btn${openPanel === "control" ? " is-active" : ""}`}
            aria-label={t.controlCenterTitle}
            title={t.controlCenterTitle}
            onClick={(e) => togglePanel("control", e)}
          >
            <SlidersHorizontal size={13.5} strokeWidth={2.2} />
          </button>
          <button
            type="button"
            className={`topbar__icon-btn topbar__clock-btn${
              openPanel === "calendar" ? " is-active" : ""
            }`}
            title={t.calendarTitle}
            onClick={(e) => togglePanel("calendar", e)}
          >
            <TopBarClockDisplay
              hour24={prefs.clock24h}
              language={prefs.language}
              showDate={prefs.showDate}
              showSeconds={prefs.clockSeconds}
              showWeekday={prefs.showWeekday}
            />
          </button>
          {prefs.showWindowControls && winState.hasWindow && winState.merged && (
            <div className="topbar__win-controls">
              <button
                type="button"
                className="topbar__win-btn"
                title={t.minimizeWin}
                aria-label={t.minimizeWin}
                onClick={() => controlActiveWindow("minimize")}
              >
                <Minus size={12} strokeWidth={2.2} />
              </button>
              <button
                type="button"
                className="topbar__win-btn"
                title={winState.maximized ? t.restoreWin : t.maximizeWin}
                aria-label={winState.maximized ? t.restoreWin : t.maximizeWin}
                onClick={() => controlActiveWindow("maximize")}
              >
                {winState.maximized ? (
                  <Copy size={10.5} strokeWidth={2.1} />
                ) : (
                  <Square size={10.5} strokeWidth={2.1} />
                )}
              </button>
              <button
                type="button"
                className="topbar__win-btn is-close"
                title={t.closeWin}
                aria-label={t.closeWin}
                onClick={() => controlActiveWindow("close")}
              >
                <X size={12.5} strokeWidth={2.2} />
              </button>
            </div>
          )}
        </div>
      </header>

      {openPanel && (
        <div className="topbar-backdrop" onClick={() => setOpenPanel(null)}>
          {openPanel === "media" && media && (
            <div
              className="topbar-popover topbar-popover--center topbar-media"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="topbar-popover__header">
                <span>{t.nowPlaying}</span>
                <span className="topbar-media__badge">
                  {media.playing ? t.playing : t.paused}
                </span>
              </div>
              <div className="topbar-media__hero">
                {media.thumbnail && (
                  <img
                    src={media.thumbnail}
                    alt=""
                    className="topbar-media__cover"
                    draggable={false}
                  />
                )}
                <div className="topbar-media__meta">
                  <div className="topbar-media__title" title={media.title}>
                    {media.title}
                  </div>
                  {media.artist && (
                    <div className="topbar-media__artist" title={media.artist}>
                      {media.artist}
                    </div>
                  )}
                </div>
              </div>
              {typeof media.duration_secs === "number" && media.duration_secs > 0 && (
                <div className="topbar-media__progress">
                  <div className="topbar-media__bar">
                    <div
                      className="topbar-media__bar-fill"
                      style={{
                        width: `${Math.min(100, Math.round(((media.position_secs ?? 0) / media.duration_secs) * 100))}%`,
                      }}
                    />
                  </div>
                  <div className="topbar-media__times">
                    <span>{formatMediaTime(media.position_secs ?? 0)}</span>
                    <span>{formatMediaTime(media.duration_secs)}</span>
                  </div>
                </div>
              )}
              <div className="topbar-media__controls">
                <button
                  type="button"
                  className="topbar-media__btn"
                  aria-label={t.previousTrack}
                  title={t.previousTrack}
                  onClick={() => sendMediaControl("prev")}
                >
                  <SkipBack size={15} strokeWidth={2.2} />
                </button>
                <button
                  type="button"
                  className="topbar-media__btn is-primary"
                  aria-label={t.playPause}
                  title={t.playPause}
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
                  aria-label={t.nextTrack}
                  title={t.nextTrack}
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
                <span>{t.systemMonitor}</span>
                <SystemMonitorNetworkSub />
              </div>

              <div className="topbar-monitor__metric">
                <div className="topbar-monitor__row">
                  <span className="topbar-monitor__label">
                    <Cpu size={12} strokeWidth={2.2} /> {t.cpuUsage}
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
                    <HardDrive size={12} strokeWidth={2.2} /> {t.ramUsage}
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

              
              {monitor && monitor.disks.length > 0 && (
                <div className="topbar-monitor__metric">
                  <div className="topbar-monitor__row">
                    <span className="topbar-monitor__label">
                      <HardDrive size={12} strokeWidth={2.2} /> {t.storageLabel}
                    </span>
                  </div>
                  <div className="topbar-monitor__disks">
                    {monitor.disks.map((d) => {
                      const pct = d.totalBytes > 0 ? Math.min(100, Math.round((d.usedBytes / d.totalBytes) * 100)) : 0;
                      return (
                        <div key={d.mount} className="topbar-monitor__disk-row">
                          <div className="topbar-monitor__row">
                            <span className="topbar-monitor__disk-lbl">{d.mount}</span>
                            <span className="topbar-monitor__val">
                              {formatBytes(d.usedBytes)} / {formatBytes(d.totalBytes)} ({pct}%)
                            </span>
                          </div>
                          <div className="topbar-monitor__bar">
                            <div className="topbar-monitor__fill is-ram" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {monitor && monitor.batteryLifeSecs !== null && (
                <div className="topbar-monitor__row topbar-monitor__bat">
                  <span className="topbar-monitor__label">
                    <BatteryMedium size={12} strokeWidth={2.2} /> {t.batteryRemaining}
                  </span>
                  <span className="topbar-monitor__val">
                    ~{Math.floor(monitor.batteryLifeSecs / 3600)}h{" "}
                    {Math.floor((monitor.batteryLifeSecs % 3600) / 60)}m
                  </span>
                </div>
              )}

              <div className="topbar-popover__sep" />
              <div className="topbar-monitor__section-title">{t.topMemoryApps}</div>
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
                  <div className="topbar-popover__meta">{t.loadingProcesses}</div>
                )}
              </div>

              <div className="topbar-popover__sep" />
              <button
                type="button"
                className="topbar-popover__item"
                disabled={ramCleaning}
                onClick={() => void handleCleanRam()}
                style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <Sparkles size={13} />
                  <span>{ramCleaning ? t.cleaningRam : (ramCleanMsg ?? t.cleanRamBtn)}</span>
                </span>
              </button>
              <button
                type="button"
                className="topbar-popover__item"
                onClick={() => runAndClose(() => launchDockApp("taskmgr"))}
              >
                {t.openTaskManager}
              </button>
            </div>
          )}

          {openPanel === "volume" && (
            <div
              className="topbar-popover topbar-popover--right"
              style={rightPopoverStyle(268)}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="topbar-popover__header">
                <span>{t.sound}</span>
                <span>{status.muted ? t.muted : `${status.volumePercent}%`}</span>
              </div>
              <div className="topbar-popover__slider-row">
                <button
                  type="button"
                  className="topbar-popover__mini-btn"
                  onClick={toggleMute}
                  title={status.muted ? t.unmute : t.mute}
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

              <div className="topbar-popover__sep" />
              <div className="topbar-mixer">
                <div className="topbar-mixer__title">{t.appMixer}</div>
                {appAudioSessions.length === 0 ? (
                  <div className="topbar-mixer__empty">{t.noAudioApps}</div>
                ) : (
                  <div className="topbar-mixer__list">
                    {appAudioSessions.map((sess) => (
                      <div key={sess.pid} className="topbar-mixer__item">
                        <div className="topbar-mixer__head">
                          <span className="topbar-mixer__name" title={sess.name}>
                            {sess.name}
                          </span>
                          <span className="topbar-mixer__pct">
                            {sess.muted ? t.mute : `${sess.volumePercent}%`}
                          </span>
                        </div>
                        <div className="topbar-popover__slider-row">
                          <button
                            type="button"
                            className="topbar-popover__mini-btn"
                            title={sess.muted ? t.unmute : t.mute}
                            onClick={() => {
                              setAppAudioSessions((prev) =>
                                prev.map((s) =>
                                  s.pid === sess.pid ? { ...s, muted: !s.muted } : s,
                                ),
                              );
                              void toggleAppAudioMute(sess.pid);
                            }}
                          >
                            {sess.muted || sess.volumePercent === 0 ? (
                              <VolumeX size={13} strokeWidth={2.2} />
                            ) : (
                              <Volume2 size={13} strokeWidth={2.2} />
                            )}
                          </button>
                          <input
                            type="range"
                            min={0}
                            max={100}
                            value={sess.muted ? 0 : sess.volumePercent}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              setAppAudioSessions((prev) =>
                                prev.map((s) =>
                                  s.pid === sess.pid
                                    ? { ...s, volumePercent: val, muted: val === 0 ? s.muted : false }
                                    : s,
                                ),
                              );
                              setAppAudioVolume(sess.pid, val);
                            }}
                            className="topbar-slider"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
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
                <span>{t.wifi}</span>
                <span>{status.wifiSignal !== null ? `${status.wifiSignal}%` : "—"}</span>
              </div>
              <div className="topbar-popover__meta">
                {status.wifiSsid ?? t.wifiNotConnected}
              </div>
              <div className="topbar-popover__sep" />
              <button
                type="button"
                className="topbar-popover__item"
                onClick={() => runAndClose(() => launchDockApp("wifi-settings"))}
              >
                {t.networkSettings}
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
                    <span className="topbar-control__name">{t.wifi}</span>
                    <span className="topbar-control__sub">
                      {status.wifiSsid ?? t.disconnected}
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
                    <span className="topbar-control__name">{t.bluetooth}</span>
                    <span className="topbar-control__sub">{t.openSettings}</span>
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
                    <span className="topbar-control__name">{t.autoHide}</span>
                    <span className="topbar-control__sub">{autohide ? t.on : t.off}</span>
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
                    <span className="topbar-control__name">{t.startup}</span>
                    <span className="topbar-control__sub">{autostart ? t.enabled : t.off}</span>
                  </span>
                </button>

                <button
                  type="button"
                  className={`topbar-control__tile${keepAwake ? " is-on" : ""}`}
                  style={{ gridColumn: "span 2" }}
                  onClick={toggleKeepAwake}
                >
                  <span className="topbar-control__badge">
                    <Coffee size={15} />
                  </span>
                  <span className="topbar-control__info">
                    <span className="topbar-control__name">{t.keepAwake}</span>
                    <span className="topbar-control__sub">{keepAwake ? t.on : t.off}</span>
                  </span>
                </button>
              </div>

              <div className="topbar-control__card">
                <div className="topbar-control__card-head">
                  <span>{t.workspaceMode}</span>
                  <span className="topbar-control__sub">
                    {workspaceMode === "default"
                      ? t.modeDefault
                      : workspaceMode === "work"
                        ? t.modeWork
                        : workspaceMode === "gaming"
                          ? t.modeGaming
                          : t.modeStudy}
                  </span>
                </div>
                <div className="topbar-modes">
                  {(
                    [
                      { id: "default" as WorkspaceMode, label: t.modeDefault, icon: <Sparkles size={13} /> },
                      { id: "work" as WorkspaceMode, label: t.modeWork, icon: <Briefcase size={13} /> },
                      { id: "gaming" as WorkspaceMode, label: t.modeGaming, icon: <Gamepad2 size={13} /> },
                      { id: "study" as WorkspaceMode, label: t.modeStudy, icon: <GraduationCap size={13} /> },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      className={`topbar-mode-btn${workspaceMode === m.id ? " is-active" : ""}`}
                      onClick={() => applyWorkspaceMode(m.id)}
                    >
                      {m.icon}
                      <span>{m.label}</span>
                    </button>
                  ))}
                </div>
                <div className="topbar-modes__desc">
                  {workspaceMode === "default"
                    ? t.modeDefaultDesc
                    : workspaceMode === "work"
                      ? t.modeWorkDesc
                      : workspaceMode === "gaming"
                        ? t.modeGamingDesc
                        : t.modeStudyDesc}
                </div>
              </div>

              <div className="topbar-control__card">
                <div className="topbar-control__card-head">
                  <span>{t.sound}</span>
                  <span className="topbar-control__sub">
                    {status.muted ? t.muted : `${status.volumePercent}%`}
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
                {audioOutputs.length > 1 && (() => {
                  const activeOut = audioOutputs.find((d) => d.is_default) ?? audioOutputs[0];
                  return (
                    <div className="topbar-audio-wrap">
                      <button
                        type="button"
                        className={`topbar-audio-toggle${audioListOpen ? " is-open" : ""}`}
                        onClick={() => setAudioListOpen((v) => !v)}
                      >
                        <span className="topbar-audio-toggle__dot" />
                        <span className="topbar-audio-toggle__name">{activeOut?.name ?? t.audioOutputFallback}</span>
                        <ChevronDown size={13} className="topbar-audio-toggle__chev" />
                      </button>
                      {audioListOpen && (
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
                                setAudioListOpen(false);
                              }}
                            >
                              <span className="topbar-audio-item__dot" />
                              <span className="topbar-audio-item__name">{dev.name}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>

              {brightness !== null && (
                <div className="topbar-control__section">
                  <div className="topbar-control__label">
                    <span>{t.display}</span>
                    <span>{brightness}%</span>
                  </div>
                  <div className="topbar-volume-row">
                    <Sun size={14} strokeWidth={2.2} style={{ opacity: 0.85, flex: "none" }} />
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={brightness}
                      aria-label={t.displayBrightnessAria}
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

              <div className="topbar-control__card">
                <div className="topbar-control__card-head">
                  <span>{t.quickTools}</span>
                </div>
                <div className="topbar-quick-tools">
                  <button
                    type="button"
                    className="topbar-mode-btn"
                    title={t.quickMoodboard}
                    onClick={() => {
                      setOpenPanel(null);
                      openMoodboardWindow();
                    }}
                  >
                    <LayoutGrid size={13} />
                    <span>{t.quickMoodboard}</span>
                  </button>
                  <button
                    type="button"
                    className={`topbar-mode-btn${jpCfg.enabled ? " is-active" : ""}`}
                    title={jt.topBarTitle}
                    onClick={() => {
                      setOpenPanel(null);
                      openJapaneseWindow();
                    }}
                  >
                    <span className="topbar__jp-glyph">{"\u3042"}</span>
                    <span>{t.quickKana}</span>
                  </button>
                  <button
                    type="button"
                    className="topbar-mode-btn"
                    title={t.quickNoteTitle}
                    onClick={() => setOpenPanel("note")}
                  >
                    <StickyNote size={13} />
                    <span>{t.quickNoteShort}</span>
                  </button>
                  <button
                    type="button"
                    className={`topbar-mode-btn${focus.pillActive ? " is-active" : ""}`}
                    title={t.focusTitle}
                    onClick={() => setOpenPanel("focus")}
                  >
                    <Timer size={13} />
                    <span>{t.focus}</span>
                  </button>
                  <button
                    type="button"
                    className={`topbar-mode-btn${status.micMuted ? " is-active" : ""}`}
                    title={status.micMuted ? t.unmuteMic : t.muteMic}
                    onClick={() => {
                      toggleMicMute();
                    }}
                  >
                    {status.micMuted ? <MicOff size={13} /> : <Mic size={13} />}
                    <span>{status.micMuted ? t.mute : t.quickMic}</span>
                  </button>
                </div>
              </div>
              <div className="topbar-control__actions">
                <button
                  type="button"
                  className={`topbar-control__action${ramCleanMsg ? " topbar-control__action--done" : ""}`}
                  disabled={ramCleaning}
                  onClick={() => void handleCleanRam()}
                >
                  <Sparkles size={13} />
                  <span>{ramCleaning ? t.cleaningRam : (ramCleanMsg ?? t.cleanRamBtn)}</span>
                </button>
                <button
                  type="button"
                  className="topbar-control__action"
                  onClick={() => runAndClose(() => launchDockApp("display-settings"))}
                >
                  <Monitor size={13} />
                  <span>{t.display}</span>
                </button>
                <button
                  type="button"
                  className="topbar-control__action"
                  onClick={() => { setOpenPanel(null); openSettingsWindow(); }}
                >
                  <Settings size={13} />
                  <span>{t.openSettings}</span>
                </button>
                <button
                  type="button"
                  className="topbar-control__action"
                  onClick={() => runAndClose(() => launchDockApp("lock"))}
                >
                  <Lock size={13} />
                  <span>{t.lockShort}</span>
                </button>
              </div>
            </div>
          )}

          {openPanel === "spotlight" && (() => {
            const mathVal = evalQuickMath(spotQuery);
            const colorInfo = evalColorPreview(spotQuery);
            const unitInfo = evalUnitConvert(spotQuery);
            const qLow = spotQuery.trim().toLowerCase();
            const showClip = qLow === "clip" || qLow.startsWith("clip ") || qLow === "clipboard";
            const quickCommands = qLow.length >= 2
              ? [
                  { id: "awake", keys: ["awake", "keep awake", "caffeine", "sleep", "menyala"], label: t.spotCmdKeepAwake, run: () => toggleKeepAwake() },
                  { id: "ram", keys: ["ram", "clean ram", "memory", "bersihkan"], label: t.spotCmdCleanRam, run: () => { void cleanSystemRam(); } },
                  { id: "moodboard", keys: ["moodboard", "board", "papan", "canvas"], label: t.spotCmdMoodboard, run: () => { void openMoodboardWindow(); } },
                  { id: "kana", keys: ["kana", "japanese", "jepang", "hiragana", "katakana"], label: t.spotCmdKana, run: () => { void openJapaneseWindow(); } },
                  { id: "settings", keys: ["settings", "pengaturan", "prefs", "config"], label: t.spotCmdSettings, run: () => { void openSettingsWindow(); } },
                  { id: "trash", keys: ["trash", "recycle", "sampah"], label: t.spotCmdTrash, run: () => { launchDockApp("trash"); } },
                ].filter((c) => c.keys.some((k) => k.includes(qLow) || qLow.includes(k)))
              : [];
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
                    placeholder={t.spotlightPlaceholder}
                    value={spotQuery}
                    onChange={(e) => setSpotQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "ArrowDown") {
                        e.preventDefault();
                        setSpotIdx((i) => Math.min(i + 1, Math.max(0, spotResults.length - 1)));
                      } else if (e.key === "ArrowUp") {
                        e.preventDefault();
                        setSpotIdx((i) => Math.max(0, i - 1));
                      } else if (e.key === "Enter" && quickCommands.length > 0 && spotResults.length === 0) {
                        e.preventDefault();
                        setOpenPanel(null);
                        quickCommands[0].run();
                      } else if (e.key === "Enter" && spotResults[spotIdx]) {
                        e.preventDefault();
                        const chosen = spotResults[spotIdx];
                        setOpenPanel(null);
                        launchFilePath(chosen.path);
                      }
                    }}
                  />
                </div>

                {quickCommands.length > 0 && (
                  <div className="topbar-spotlight__cmds">
                    {quickCommands.map((cmd) => (
                      <button
                        key={cmd.id}
                        type="button"
                        className="topbar-spotlight__cmd"
                        onClick={() => {
                          setOpenPanel(null);
                          cmd.run();
                        }}
                      >
                        <span className="topbar-spotlight__cmd-tag">{t.spotCmdTag}</span>
                        <span>{cmd.label}</span>
                      </button>
                    ))}
                  </div>
                )}

                {mathVal !== null && (
                  <div className="topbar-spotlight__math">
                    <span className="topbar-spotlight__math-expr">{spotQuery.trim()} =</span>
                    <strong className="topbar-spotlight__math-val">{mathVal}</strong>
                  </div>
                )}


                {colorInfo && (
                  <div className="topbar-spotlight__color">
                    <span
                      className="topbar-spotlight__swatch"
                      style={{ backgroundColor: colorInfo.hex }}
                      aria-hidden="true"
                    />
                    <div className="topbar-spotlight__color-meta">
                      <button
                        type="button"
                        className="topbar-spotlight__chip"
                        onClick={() => copyTextQuick(colorInfo.hex, "hex")}
                      >
                        {spotCopied === "hex" ? t.quickNoteCopied : colorInfo.hex}
                      </button>
                      <button
                        type="button"
                        className="topbar-spotlight__chip"
                        onClick={() => copyTextQuick(colorInfo.rgb, "rgb")}
                      >
                        {spotCopied === "rgb" ? t.quickNoteCopied : colorInfo.rgb}
                      </button>
                    </div>
                  </div>
                )}

                {unitInfo && (
                  <button
                    type="button"
                    className="topbar-spotlight__math topbar-spotlight__unit"
                    onClick={() => copyTextQuick(unitInfo.result, "unit")}
                  >
                    <span className="topbar-spotlight__math-expr">{unitInfo.expr}</span>
                    <strong className="topbar-spotlight__math-val">
                      {spotCopied === "unit" ? t.quickNoteCopied : unitInfo.result}
                    </strong>
                  </button>
                )}

                {showClip && (
                  <div className="topbar-spotlight__clip">
                    <div className="topbar-spotlight__clip-head">
                      <span className="topbar-spotlight__clip-title">
                        <Clipboard size={13} />
                        {t.spotlightClipTitle}
                      </span>
                      <div className="topbar-spotlight__clip-actions">
                        <button
                          type="button"
                          className="topbar-spotlight__chip"
                          onClick={readClipboardPreview}
                        >
                          {t.spotlightClipRead}
                        </button>
                        <button
                          type="button"
                          className="topbar-spotlight__chip is-primary"
                          onClick={() => {
                            setOpenPanel(null);
                            openClipboardHistory();
                          }}
                        >
                          {t.spotlightClipOpen}
                        </button>
                      </div>
                    </div>
                    {clipPreview && (
                      <div className="topbar-spotlight__clip-preview">{clipPreview}</div>
                    )}
                    {clipStatus === "empty" && (
                      <div className="topbar-spotlight__clip-hint">{t.spotlightClipEmpty}</div>
                    )}
                    {clipStatus === "blocked" && (
                      <div className="topbar-spotlight__clip-hint">{t.spotlightClipBlocked}</div>
                    )}
                  </div>
                )}

                <div className="topbar-spotlight__list">
                  {/^(mood|papan|board|\u30e0\u30fc\u30c9|\ubb34\ub4dc)/i.test(spotQuery.trim()) && (
                    <button
                      key="spotlight-moodboard-hit"
                      type="button"
                      className="topbar-spotlight__item is-selected"
                      onClick={() => {
                        setOpenPanel(null);
                        openMoodboardWindow();
                      }}
                    >
                      <LayoutGrid size={15} />
                      <span>Moodboard</span>
                    </button>
                  )}
                  {spotResults.length === 0 ? (
                    <div className="topbar-tray__empty">{t.spotlightNoMatch}</div>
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

          {openPanel === "note" && (
            <div
              className="topbar-popover topbar-popover--right topbar-note"
              style={rightPopoverStyle(286)}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="topbar-popover__header">
                <span>{t.quickNoteTitle}</span>
                <div className="topbar-note__actions">
                  <button
                    type="button"
                    className="topbar-note__btn"
                    title={t.quickNoteCopy}
                    disabled={!quickNote}
                    onClick={() => {
                      if (!quickNote || !navigator.clipboard?.writeText) return;
                      void navigator.clipboard.writeText(quickNote).then(() => {
                        setNoteCopied(true);
                        window.setTimeout(() => setNoteCopied(false), 1200);
                      }).catch(() => {});
                    }}
                  >
                    {noteCopied ? <Check size={12} /> : <Copy size={12} />}
                    <span>{noteCopied ? t.quickNoteCopied : t.quickNoteCopy}</span>
                  </button>
                  <button
                    type="button"
                    className="topbar-note__btn"
                    title={t.quickNoteClear}
                    disabled={!quickNote}
                    onClick={() => handleNoteChange("")}
                  >
                    <Trash2 size={12} />
                    <span>{t.quickNoteClear}</span>
                  </button>
                </div>
              </div>
              <div className="topbar-note__tabs">
                {quickNotes.map((n, idx) => (
                  <div
                    key={n.id}
                    className={`topbar-note__tab${n.id === activeNoteObj?.id ? " is-active" : ""}`}
                  >
                    <button
                      type="button"
                      className="topbar-note__tab-btn"
                      onClick={() => setActiveNoteId(n.id)}
                    >
                      #{idx + 1}
                    </button>
                    {quickNotes.length > 1 && (
                      <button
                        type="button"
                        className="topbar-note__tab-x"
                        onClick={() => handleRemoveNoteTab(n.id)}
                      >
                        <X size={10} />
                      </button>
                    )}
                  </div>
                ))}
                <button
                  type="button"
                  className="topbar-note__tab-add"
                  title={t.quickNoteNew}
                  onClick={handleAddNoteTab}
                >
                  <Plus size={12} />
                </button>
              </div>
              <textarea
                className="topbar-note__input"
                autoFocus
                rows={7}
                placeholder={t.quickNotePlaceholder}
                value={quickNote}
                onChange={(e) => handleNoteChange(e.target.value)}
              />
            </div>
          )}

          {openPanel === "focus" && (
            <div
              className="topbar-popover topbar-popover--right topbar-focus"
              style={rightPopoverStyle(274)}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="topbar-popover__header">
                <span>{t.focus}</span>
                <span className="topbar-monitor__sub">{t.completedCount(focus.sessions)}</span>
              </div>

              <div className="topbar-focus__tabs">
                {(["pomodoro", "timer", "stopwatch"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={`topbar-focus__tab${focus.mode === m ? " is-active" : ""}`}
                    onClick={() => focus.switchMode(m)}
                  >
                    {m === "pomodoro" ? t.pomodoro : m === "timer" ? t.timer : t.stopwatch}
                  </button>
                ))}
              </div>

              {focus.mode === "pomodoro" && (
                <div className="topbar-focus__phases">
                  {(["focus", "short", "long"] as const).map((ph) => (
                    <button
                      key={ph}
                      type="button"
                      className={`topbar-focus__chip${focus.phase === ph ? " is-active" : ""}`}
                      onClick={() => focus.selectPhase(ph)}
                    >
                      {ph === "focus"
                        ? `${t.phaseFocus} ${focus.cfg.focusMin}${t.minutesShort}`
                        : ph === "short"
                          ? `${t.phaseShort} ${focus.cfg.shortMin}${t.minutesShort}`
                          : `${t.phaseLong} ${focus.cfg.longMin}${t.minutesShort}`}
                    </button>
                  ))}
                </div>
              )}

              {focus.mode === "timer" && (
                <div className="topbar-focus__presets">
                  {[5, 10, 15, 30, 45, 60].map((min) => (
                    <button
                      key={min}
                      type="button"
                      className={`topbar-focus__chip${focus.cfg.timerMin === min ? " is-active" : ""}`}
                      onClick={() => focus.setTimerPreset(min)}
                    >
                      {min}{t.minutesShort}
                    </button>
                  ))}
                </div>
              )}

              <div className="topbar-focus__display">
                <div className="topbar-focus__clock">{formatTimerClock(focus.displaySec)}</div>
                <div className="topbar-focus__sub">
                  {focus.mode === "pomodoro"
                    ? focus.phase === "focus"
                      ? t.sessionFocus
                      : focus.phase === "short"
                        ? t.sessionShort
                        : t.sessionLong
                    : focus.mode === "timer"
                      ? t.timer
                      : t.stopwatch}
                </div>
              </div>

              <div className="topbar-focus__actions">
                <button
                  type="button"
                  className={`topbar-focus__btn is-primary${focus.running ? " is-running" : ""}`}
                  onClick={focus.toggleRun}
                >
                  {focus.running ? <Pause size={13} /> : <Play size={13} />}
                  <span>{focus.running ? t.pause : t.start}</span>
                </button>
                {focus.mode === "stopwatch" && (
                  <button
                    type="button"
                    className="topbar-focus__btn"
                    onClick={focus.addLap}
                    disabled={!focus.running}
                  >
                    <Flag size={13} />
                    <span>{t.lap}</span>
                  </button>
                )}
                <button
                  type="button"
                  className="topbar-focus__btn"
                  onClick={focus.resetCurrent}
                  title={t.reset}
                >
                  <RotateCcw size={13} />
                  <span>{t.reset}</span>
                </button>
              </div>

              {focus.mode === "stopwatch" && focus.laps.length > 0 && (
                <div className="topbar-focus__laps">
                  {focus.laps.slice(0, 4).map((sec, i) => (
                    <div key={`${sec}-${i}`} className="topbar-focus__lap">
                      <span>#{focus.laps.length - i}</span>
                      <span>{formatTimerClock(sec)}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="topbar-popover__sep" />

              <div className="topbar-focus__ambient-head">
                <span>{t.ambientTitle}</span>
                <button
                  type="button"
                  className={`topbar-focus__auto${focus.cfg.autoAmbient ? " is-on" : ""}`}
                  onClick={focus.toggleAutoAmbient}
                >
                  {t.autoFocus}
                </button>
              </div>

              <div className="topbar-focus__sounds">
                {AMBIENT_SOUNDS.map((snd) => (
                  <button
                    key={snd.id}
                    type="button"
                    className={`topbar-focus__sound${focus.cfg.ambientSound === snd.id ? " is-active" : ""}`}
                    onClick={() => focus.selectAmbient(snd.id)}
                  >
                    {ambientLabel(snd.id)}
                  </button>
                ))}
              </div>

              {focus.cfg.ambientSound !== "off" && (
                <div className="topbar-focus__vol">
                  <span>{t.volShort}</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={focus.cfg.ambientVolume}
                    onChange={(e) => focus.setAmbientVolume(Number(e.target.value))}
                    className="topbar-slider"
                  />
                  <span>{focus.cfg.ambientVolume}%</span>
                </div>
              )}
            </div>
          )}

          {openPanel === "tray" && (
            <div
              className="topbar-popover topbar-popover--right topbar-tray"
              style={rightPopoverStyle(256)}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="topbar-popover__header">
                <span>{t.systemTray}</span>
                <span className="topbar-monitor__sub">
                  {trayLoading ? t.loading : t.appsCount(trayItems.length)}
                </span>
              </div>

              {trayLoading ? (
                <div className="topbar-tray__empty">{t.trayScanning}</div>
              ) : trayItems.length === 0 ? (
                <div className="topbar-tray__empty">{t.trayEmpty}</div>
              ) : (
                <div className="topbar-tray__grid">
                  {trayItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={`topbar-tray__tile${selectedTray?.id === item.id ? " is-selected" : ""}`}
                      title={t.trayTileHint(item.label)}
                      onMouseEnter={() => setHoveredTray(item.label)}
                      onMouseLeave={() => setHoveredTray(null)}
                      onClick={() => {
                        void activateTrayItem(item.pid, item.exePath);
                        window.setTimeout(() => setOpenPanel(null), 40);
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
                        void activateTrayItem(target.pid, target.exePath);
                        window.setTimeout(() => setOpenPanel(null), 40);
                      }}
                    >
                      {t.trayOpen}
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
                      {t.trayQuit}
                    </button>
                  </div>
                </div>
              )}

              <div className="topbar-tray__footer">
                <span className="topbar-tray__hover" title={hoveredTray ?? ""}>
                  {hoveredTray ?? t.trayHoverHint}
                </span>
                <button
                  type="button"
                  className="topbar-tray__native-btn"
                  title={t.winTrayTooltip}
                  onClick={() => {
                    setOpenPanel(null);
                    openNativeTray();
                  }}
                >
                  {t.winTray}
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
                  aria-label={t.prevMonth}
                  onClick={() => shiftMonth(-1)}
                >
                  <ChevronLeft size={14} strokeWidth={2.2} />
                </button>
                <button
                  type="button"
                  className="topbar-calendar__title"
                  title={t.backToToday}
                  onClick={resetToToday}
                >
                  {calendarLabel}
                </button>
                <button
                  type="button"
                  className="topbar-popover__mini-btn"
                  aria-label={t.nextMonth}
                  onClick={() => shiftMonth(1)}
                >
                  <ChevronRight size={14} strokeWidth={2.2} />
                </button>
              </div>

              <div className="topbar-calendar__grid">
                {t.weekdays.map((wd) => (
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
              <div className="topbar-popover__sep" />
              <button
                type="button"
                className="topbar-popover__item"
                onClick={() => runAndClose(openNotifications)}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
                  <Bell size={13} strokeWidth={2.1} />
                  <span>{t.notificationsTitle}</span>
                </span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
