import { useEffect, useState } from "react";
import { Palette, RotateCcw, Sliders, Cpu, Power, Keyboard, Monitor, RefreshCw, Search, X, PanelBottom, Globe, Folder, Terminal, Music, FileCode, Clock, Maximize2, LayoutGrid } from "lucide-react";
import { PAVILION_LANGUAGES, getTranslations } from "../../i18n/translations";
import {
  DEFAULT_PAVILION_PREFS,
  PAVILION_ACCENTS,
  openJapaneseWindow,
  getAutohideDock,
  getAutostart,
  getTaskbarHidden,
  quitPavilion,
  restartPavilion,
  setAutohideDock,
  setAutostart,
  setDockShowDelayMs,
  setDockHideDelayMs,
  setDockTriggerMode,
  setAnimationFps,
  setDockFollowCursor,
  setWinKeyHookEnabled,
  exportPavilionBackup,
  setGenieDurationMs,
  setGenieEnabled,
  setTaskbarHidden,
  setAutohideTopbarTabbed,
  setMergeTitlebarEnabled,
  getAppVersion,
  getDisplays,
  setDisplayRefreshRate,
  setDisplayOrientation,
  identifyDisplays,
  getBrightness,
  setBrightness,
  getWindowsAccentColor,
  openExternalUrl,
  setSpotlightHotkey,
  setCustomTitlebarTuckConfig,
  setTitlebarExcludedApps,
  cleanSystemRam,
  formatBytes,
  usePavilionPrefs,
  type DisplayInfo,
  type DockTriggerMode,
  type PavilionTheme,
  type SpotlightHotkeyCombo,
  type TopbarScale,
} from "../../hooks/useSystem";

type TabId = "general" | "dock" | "appearance" | "display" | "shortcuts" | "system";

const THEME_PRESETS: Array<{ id: string; label: string; theme: PavilionTheme; accent: string; opacity: number }> = [
  { id: "frost", label: "Frost Glass", theme: "glass", accent: "#60a5fa", opacity: 84 },
  { id: "oled", label: "Midnight OLED", theme: "dark", accent: "#818cf8", opacity: 98 },
  { id: "nordic", label: "Nordic Slate", theme: "dark", accent: "#38bdf8", opacity: 88 },
  { id: "paper", label: "Paper Light", theme: "light", accent: "#2563eb", opacity: 90 },
];

export function SettingsWindow() {
  const [tab, setTab] = useState<TabId>("general");
  const [appVersion, setAppVersion] = useState("0.1.0");
  const [prefs, updatePrefs, resetPrefs] = usePavilionPrefs();
  const t = getTranslations(prefs.language);
  const [autohide, setAutohide] = useState(true);
  const [autostart, setAutostartState] = useState(false);
  const [taskbarHidden, setTaskbarHiddenState] = useState(true);
  const [backupNotice, setBackupNotice] = useState<string | null>(null);
  const [folderBackupBusy, setFolderBackupBusy] = useState(false);
  const [folderBackupMsg, setFolderBackupMsg] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [ramCleaning, setRamCleaning] = useState(false);
  const [ramCleanMsg, setRamCleanMsg] = useState<string | null>(null);
  const [exclInput, setExclInput] = useState("");
  const [tuckInput, setTuckInput] = useState("");
  const [displays, setDisplays] = useState<DisplayInfo[]>([]);
  const [displaysLoading, setDisplaysLoading] = useState(false);
  const [previewHoverIdx, setPreviewHoverIdx] = useState<number | null>(null);
  const [selectedDisplayName, setSelectedDisplayName] = useState<string | null>(null);
  const [displayBusy, setDisplayBusy] = useState(false);
  const [screenBrightness, setScreenBrightness] = useState<number | null>(null);

  const refreshDisplays = () => {
    setDisplaysLoading(true);
    void getDisplays()
      .then((list) => {
        setDisplays(list);
        setSelectedDisplayName((prev) => {
          if (prev && list.some((d) => d.name === prev)) return prev;
          return list.find((d) => d.isPrimary)?.name ?? list[0]?.name ?? null;
        });
      })
      .catch(() => {})
      .finally(() => {
        setDisplaysLoading(false);
      });
  };

  useEffect(() => {
    void getAutohideDock().then(setAutohide);
    void getAppVersion().then(setAppVersion);
    void getAutostart().then(setAutostartState);
    void getTaskbarHidden().then(setTaskbarHiddenState);
    refreshDisplays();
    void getBrightness().then((b) => { if (typeof b === "number") setScreenBrightness(b); }).catch(() => {});
    setGenieEnabled(prefs.genieEnabled);
    setGenieDurationMs(prefs.genieDurationMs);
    setDockShowDelayMs(prefs.dockShowDelayMs);
    setDockHideDelayMs(prefs.dockHideDelayMs);
    setDockTriggerMode(prefs.dockTriggerMode);
    setAnimationFps(prefs.animationFps);
    setDockFollowCursor(prefs.dockFollowCursor);
  }, []);

  const toggleAutohide = () => {
    const next = !autohide;
    setAutohide(next);
    void setAutohideDock(next);
  };

  const toggleAutostart = () => {
    const next = !autostart;
    void setAutostart(next).then(setAutostartState);
  };

  const toggleTaskbarHidden = () => {
    const next = !taskbarHidden;
    setTaskbarHiddenState(next);
    void setTaskbarHidden(next).then(setTaskbarHiddenState);
  };

  const searchItems: Array<{ tab: TabId; tabLabel: string; label: string; desc: string; kw: string }> = [
    { tab: "general", tabLabel: t.tabGeneral, label: t.languageLabel, desc: t.languageDesc, kw: "language bahasa" },
    { tab: "dock", tabLabel: t.tabDock, label: t.dockTriggerTitle, desc: t.dockSubtitle, kw: "dock trigger smart dodge hover always" },
    { tab: "dock", tabLabel: t.tabDock, label: t.dockHideDelayLabel, desc: `${prefs.dockHideDelayMs} ms`, kw: "dock hide delay ms jeda" },
    { tab: "dock", tabLabel: t.tabDock, label: t.dockIconSizingTitle, desc: `${prefs.dockIconPx}px`, kw: "dock icon size magnification zoom" },
    { tab: "dock", tabLabel: t.tabDock, label: t.dockDefaultAppsTitle, desc: t.dockDefaultBrowser, kw: "dock default browser files terminal music editor" },
    { tab: "display", tabLabel: t.tabDisplay, label: t.animationFpsLabel, desc: t.animationFpsDesc, kw: "fps refresh rate hz animation smooth" },
    { tab: "general", tabLabel: t.tabGeneral, label: t.autoHideDock, desc: t.autoHideDockDesc, kw: "dock autohide" },
    { tab: "general", tabLabel: t.tabGeneral, label: t.dockMagLabel, desc: t.dockMagDesc, kw: "dock magnification" },
    { tab: "general", tabLabel: t.tabGeneral, label: t.dockSizeLabel, desc: t.dockSizeDesc, kw: "dock size" },
    { tab: "general", tabLabel: t.tabGeneral, label: t.genieLabel, desc: t.genieDesc, kw: "genie minimize" },
    { tab: "general", tabLabel: t.tabGeneral, label: t.autostartLabel, desc: t.autostartDesc, kw: "startup windows" },
    { tab: "appearance", tabLabel: t.tabAppearance, label: t.themePresetsLabel, desc: t.themePresetsDesc, kw: "preset frost oled nordic paper" },
    { tab: "appearance", tabLabel: t.tabAppearance, label: t.themeLabel, desc: t.themeDesc, kw: "dark light glass theme" },
    { tab: "appearance", tabLabel: t.tabAppearance, label: t.accentLabel, desc: t.accentDesc, kw: "color accent hex" },
    { tab: "appearance", tabLabel: t.tabAppearance, label: t.opacityLabel, desc: `${prefs.opacity}%`, kw: "opacity transparency" },
    { tab: "appearance", tabLabel: t.tabAppearance, label: t.blurLabel, desc: `${prefs.blurPx}px`, kw: "blur frosted glass" },
    { tab: "appearance", tabLabel: t.tabAppearance, label: t.topbarScaleLabel, desc: t.topbarScaleDesc, kw: "scale text font size compact large" },
    { tab: "appearance", tabLabel: t.tabAppearance, label: t.clockSecondsLabel, desc: t.clockSecondsDesc, kw: "clock seconds" },
    { tab: "appearance", tabLabel: t.tabAppearance, label: t.showWeekdayLabel, desc: t.showWeekdayDesc, kw: "weekday day date" },
    { tab: "appearance", tabLabel: t.tabAppearance, label: t.mergeTitlebarLabel, desc: t.mergeTitlebarDesc, kw: "titlebar maximize" },
    { tab: "appearance", tabLabel: t.tabAppearance, label: t.autohideTopbarTabbedLabel, desc: t.autohideTopbarTabbedDesc, kw: "tabbed autohide" },
    { tab: "appearance", tabLabel: t.tabAppearance, label: t.dockStyleLabel, desc: t.dockStyleDesc, kw: "dock style" },
    { tab: "appearance", tabLabel: t.tabAppearance, label: t.clock24hLabel, desc: t.clock24hDesc, kw: "clock time" },
    { tab: "appearance", tabLabel: t.tabAppearance, label: t.showDateLabel, desc: t.showDateDesc, kw: "date" },
    { tab: "appearance", tabLabel: t.tabAppearance, label: t.netSpeedLabel, desc: t.netSpeedDesc, kw: "network speed" },
    { tab: "appearance", tabLabel: t.tabAppearance, label: t.showNowPlayingLabel, desc: t.showNowPlayingDesc, kw: "media now playing" },
    { tab: "appearance", tabLabel: t.tabAppearance, label: t.showFocusPillLabel, desc: t.showFocusPillDesc, kw: "focus timer widget" },
    { tab: "appearance", tabLabel: t.tabAppearance, label: t.showKanaPopLabel, desc: t.showKanaPopDesc, kw: "kana japanese widget" },
    { tab: "appearance", tabLabel: t.tabAppearance, label: t.showQuickNoteLabel, desc: t.showQuickNoteDesc, kw: "note scratchpad memo widget" },
    { tab: "appearance", tabLabel: t.tabAppearance, label: t.showWorkspacePillLabel, desc: t.showWorkspacePillDesc, kw: "workspace widget" },
    { tab: "appearance", tabLabel: t.tabAppearance, label: t.showWindowControlsLabel, desc: t.showWindowControlsDesc, kw: "window controls widget" },
    { tab: "appearance", tabLabel: t.tabAppearance, label: t.showActiveAppLabel, desc: t.showActiveAppDesc, kw: "active app widget" },
    { tab: "appearance", tabLabel: t.tabAppearance, label: t.reduceMotionLabel, desc: t.reduceMotionDesc, kw: "reduce motion" },
    { tab: "shortcuts", tabLabel: t.tabShortcuts, label: t.spotlightHotkeyLabel, desc: t.spotlightHotkeyDesc, kw: "spotlight alt ctrl space hotkey" },
    { tab: "system", tabLabel: t.tabSystem, label: t.diagnosticsLabel, desc: "DPI / resolution / Kana Pop", kw: "diagnostics info dpi screen kana" },
    { tab: "system", tabLabel: t.tabSystem, label: t.updatesLabel, desc: t.updatesDesc, kw: "update github" },
    { tab: "system", tabLabel: t.tabSystem, label: t.trimRamLabel, desc: t.trimRamDesc, kw: "ram memory trim" },
    { tab: "system", tabLabel: t.tabSystem, label: t.titlebarExclusionsLabel, desc: t.titlebarExclusionsDesc, kw: "exclude titlebar exe" },
    { tab: "system", tabLabel: t.tabSystem, label: t.hideTaskbarLabel, desc: t.hideTaskbarDesc, kw: "windows taskbar" },
    { tab: "system", tabLabel: t.tabSystem, label: t.backupLabel, desc: t.exportJson, kw: "backup export import" },
    { tab: "system", tabLabel: t.tabSystem, label: t.restartLabel, desc: t.restartDesc, kw: "restart" },
  ];
  const q = searchQuery.trim().toLowerCase();
  const filteredSearch = q
    ? searchItems.filter((it) => `${it.label} ${it.desc} ${it.kw} ${it.tabLabel}`.toLowerCase().includes(q))
    : [];

  const addExclusion = () => {
    const cleaned = exclInput.trim();
    if (!cleaned) return;
    if (!prefs.titlebarExcludedApps.some((x) => x.toLowerCase() === cleaned.toLowerCase())) {
      const next = [...prefs.titlebarExcludedApps, cleaned];
      updatePrefs({ titlebarExcludedApps: next });
      setTitlebarExcludedApps(next);
    }
    setExclInput("");
  };

  const removeExclusion = (appName: string) => {
    const next = prefs.titlebarExcludedApps.filter((x) => x !== appName);
    updatePrefs({ titlebarExcludedApps: next });
    setTitlebarExcludedApps(next);
  };

  const addTuckApp = () => {
    const cleaned = tuckInput.trim().toLowerCase().replace(/\.exe$/i, "");
    if (!cleaned) return;
    if (!prefs.customTitlebarTuckApps.some((x) => x.toLowerCase() === cleaned)) {
      const next = [...prefs.customTitlebarTuckApps, cleaned];
      updatePrefs({ customTitlebarTuckApps: next });
      setCustomTitlebarTuckConfig(prefs.customTitlebarTuckEnabled, next, prefs.customTitlebarTuckHeight);
    }
    setTuckInput("");
  };

  const removeTuckApp = (appName: string) => {
    const next = prefs.customTitlebarTuckApps.filter((x) => x !== appName);
    updatePrefs({ customTitlebarTuckApps: next });
    setCustomTitlebarTuckConfig(prefs.customTitlebarTuckEnabled, next, prefs.customTitlebarTuckHeight);
  };

  const resetCurrentTab = () => {
    const d = DEFAULT_PAVILION_PREFS;
    if (tab === "general") {
      updatePrefs({ language: d.language, dockMagnification: d.dockMagnification, dockSize: d.dockSize, genieEnabled: d.genieEnabled });
    } else if (tab === "dock") {
      updatePrefs({
        dockTriggerMode: d.dockTriggerMode,
        dockHideDelayMs: d.dockHideDelayMs,
        dockIconPx: d.dockIconPx,
        dockMaxZoomPx: d.dockMaxZoomPx,
        dockMagnification: d.dockMagnification,
        defaultApps: d.defaultApps,
      });
      setDockHideDelayMs(d.dockHideDelayMs);
      setDockTriggerMode(d.dockTriggerMode);
    } else if (tab === "display") {
      updatePrefs({ dockFollowCursor: d.dockFollowCursor, animationFps: d.animationFps });
      setDockFollowCursor(d.dockFollowCursor);
      setAnimationFps(d.animationFps);
    } else if (tab === "appearance") {
      updatePrefs({
        theme: d.theme, accent: d.accent, opacity: d.opacity, blurPx: d.blurPx, topbarScale: d.topbarScale,
        dockStyle: d.dockStyle, clock24h: d.clock24h, clockSeconds: d.clockSeconds, showDate: d.showDate,
        showWeekday: d.showWeekday, showNetworkSpeed: d.showNetworkSpeed, showNowPlaying: d.showNowPlaying,
        reduceMotion: d.reduceMotion, mergeTitlebar: d.mergeTitlebar, autohideTopbarTabbed: d.autohideTopbarTabbed,
        showActiveApp: d.showActiveApp, showFocusPill: d.showFocusPill, showKanaPop: d.showKanaPop, showQuickNote: d.showQuickNote,
        showWorkspacePill: d.showWorkspacePill, showWindowControls: d.showWindowControls,
      });
      setMergeTitlebarEnabled(d.mergeTitlebar);
      setAutohideTopbarTabbed(d.autohideTopbarTabbed);
    } else if (tab === "shortcuts") {
      updatePrefs({ spotlightHotkey: d.spotlightHotkey });
      setSpotlightHotkey(d.spotlightHotkey);
    } else {
      updatePrefs({ genieDurationMs: d.genieDurationMs, dockShowDelayMs: d.dockShowDelayMs, titlebarExcludedApps: d.titlebarExcludedApps, customTitlebarTuckEnabled: d.customTitlebarTuckEnabled, customTitlebarTuckApps: d.customTitlebarTuckApps, customTitlebarTuckHeight: d.customTitlebarTuckHeight });
      setGenieDurationMs(d.genieDurationMs);
      setDockShowDelayMs(d.dockShowDelayMs);
    setDockHideDelayMs(d.dockHideDelayMs);
    setDockTriggerMode(d.dockTriggerMode);
    setAnimationFps(d.animationFps);
    setDockFollowCursor(d.dockFollowCursor);
      setDockFollowCursor(d.dockFollowCursor);
      setTitlebarExcludedApps(d.titlebarExcludedApps);
    setCustomTitlebarTuckConfig(d.customTitlebarTuckEnabled, d.customTitlebarTuckApps, d.customTitlebarTuckHeight);
      setCustomTitlebarTuckConfig(d.customTitlebarTuckEnabled, d.customTitlebarTuckApps, d.customTitlebarTuckHeight);
    }
  };

  const diagRes = `${window.screen.width}x${window.screen.height}`;
  const diagDpr = (window.devicePixelRatio || 1).toFixed(1).replace(/\.0$/, "");

  const resetAllSettings = () => {
    const d = DEFAULT_PAVILION_PREFS;
    resetPrefs();
    setMergeTitlebarEnabled(d.mergeTitlebar);
    setAutohideTopbarTabbed(d.autohideTopbarTabbed);
    setSpotlightHotkey(d.spotlightHotkey);
    setTitlebarExcludedApps(d.titlebarExcludedApps);
    setGenieEnabled(d.genieEnabled);
    setGenieDurationMs(d.genieDurationMs);
    setDockShowDelayMs(d.dockShowDelayMs);
    if (!autohide) toggleAutohide();
  };

  const activeTabLabel =
    tab === "general"
      ? t.tabGeneral
      : tab === "dock"
        ? t.tabDock
        : tab === "appearance"
        ? t.tabAppearance
        : tab === "display"
          ? t.tabDisplay
          : tab === "shortcuts"
          ? t.tabShortcuts
          : t.tabSystem;

  const activeTabSubtitle =
    tab === "general"
      ? `${t.languageLabel}, ${t.dockSizeLabel.toLowerCase()}, & ${t.autostartLabel.toLowerCase()}`
      : tab === "dock"
        ? t.dockSubtitle
        : tab === "appearance"
        ? `${t.themeLabel}, ${t.blurLabel.toLowerCase()}, ${t.accentLabel.toLowerCase()}, & widgets`
        : tab === "display"
          ? t.displaySubtitle
          : tab === "shortcuts"
          ? t.spotlightHotkeyDesc
          : `${t.diagnosticsLabel}, ${t.backupLabel.toLowerCase()}, & shell`;

  const currentLangLabel =
    PAVILION_LANGUAGES.find((l) => l.id === prefs.language)?.label ?? prefs.language;

  const themeLabelVal =
    prefs.theme === "dark" ? t.themeDark : prefs.theme === "light" ? t.themeLight : t.themeGlass;

  const dockSizeLabelVal =
    prefs.dockSize === "compact"
      ? t.scaleCompact
      : prefs.dockSize === "large"
        ? t.scaleLarge
        : t.scaleNormal;

  const hotkeyLabelVal =
    prefs.spotlightHotkey === "alt+space"
      ? "Alt + Space"
      : prefs.spotlightHotkey === "ctrl+space"
        ? "Ctrl + Space"
        : prefs.spotlightHotkey === "ctrl+alt+space"
          ? "Ctrl + Alt + Space"
          : t.off;

  return (
    <div className="settings-app">
      <aside className="settings-app__rail">
        <nav className="settings-app__nav" aria-label={t.settingsHeading}>
          <button
            type="button"
            className={`settings-app__nav-btn${tab === "general" ? " is-active" : ""}`}
            onClick={() => { setSearchQuery(""); setTab("general"); }}
          >
            <Sliders size={17} />
            <span>{t.tabGeneral}</span>
          </button>
          <button
            type="button"
            className={`settings-app__nav-btn${tab === "dock" ? " is-active" : ""}`}
            onClick={() => { setSearchQuery(""); setTab("dock"); }}
          >
            <PanelBottom size={17} />
            <span>{t.tabDock}</span>
          </button>
          <button
            type="button"
            className={`settings-app__nav-btn${tab === "appearance" ? " is-active" : ""}`}
            onClick={() => { setSearchQuery(""); setTab("appearance"); }}
          >
            <Palette size={17} />
            <span>{t.tabAppearance}</span>
          </button>
          <button
            type="button"
            className={`settings-app__nav-btn${tab === "display" ? " is-active" : ""}`}
            onClick={() => { setSearchQuery(""); setTab("display"); refreshDisplays(); }}
          >
            <Monitor size={17} />
            <span>{t.tabDisplay}</span>
          </button>
          <button
            type="button"
            className={`settings-app__nav-btn${tab === "shortcuts" ? " is-active" : ""}`}
            onClick={() => { setSearchQuery(""); setTab("shortcuts"); }}
          >
            <Keyboard size={17} />
            <span>{t.tabShortcuts}</span>
          </button>
          <button
            type="button"
            className={`settings-app__nav-btn${tab === "system" ? " is-active" : ""}`}
            onClick={() => { setSearchQuery(""); setTab("system"); }}
          >
            <Cpu size={17} />
            <span>{t.tabSystem}</span>
          </button>
        </nav>

        <div className="settings-app__rail-footer">
          <button
            type="button"
            className="settings-app__rail-icon"
            onClick={restartPavilion}
            title={t.restartBtn}
            aria-label={t.restartBtn}
          >
            <RotateCcw size={16} />
          </button>
          <button
            type="button"
            className="settings-app__rail-icon is-danger"
            onClick={quitPavilion}
            title={t.quitPavilionBtn}
            aria-label={t.quitPavilionBtn}
          >
            <Power size={16} />
          </button>
        </div>
      </aside>

      <main className="settings-app__center">
        <header className="settings-app__topbar">
          <div className="settings-app__breadcrumb">
            <span>{t.settingsHeading}</span>
            <span className="settings-app__crumb-sep">/</span>
            <span className="settings-app__crumb-cur">{q ? t.searchSettingsPlaceholder.replace("...", "") : activeTabLabel}</span>
          </div>
          <div className="settings-app__search">
            <Search size={14} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.searchSettingsPlaceholder}
              aria-label={t.searchSettingsPlaceholder}
            />
            {searchQuery && (
              <button type="button" className="settings-app__search-clear" onClick={() => setSearchQuery("")} aria-label="Clear">
                <X size={12} />
              </button>
            )}
          </div>
        </header>

        <div className="settings-app__scroll">
          <div className="settings-app__page-head">
            <h1 className="settings-app__heading">
              {q ? t.searchSettingsPlaceholder.replace("...", "") : activeTabLabel}
            </h1>
            {!q && <p className="settings-app__subtitle">{activeTabSubtitle}</p>}
          </div>

        {q && (
          <div className="settings-search-results">
            {filteredSearch.length === 0 ? (
              <div className="settings-search-empty">{t.searchNoResults}</div>
            ) : (
              filteredSearch.map((it, idx) => (
                <button
                  key={`${it.tab}-${idx}`}
                  type="button"
                  className="settings-search-item"
                  onClick={() => { setTab(it.tab); setSearchQuery(""); }}
                >
                  <div className="topbar-settings__info">
                    <span className="topbar-settings__label">{it.label}</span>
                    <span className="topbar-settings__desc">{it.desc}</span>
                  </div>
                  <span className="settings-search-badge">{it.tabLabel}</span>
                </button>
              ))
            )}
          </div>
        )}

        {!q && tab === "general" && (
          <div className="topbar-settings__list">
            <div className="settings-section-label">{t.languageLabel}</div>
            <div className="topbar-settings__row">
              <div className="topbar-settings__info">
                <span className="topbar-settings__label">{t.languageLabel}</span>
                <span className="topbar-settings__desc">{t.languageDesc}</span>
              </div>
              <div className="topbar-settings__seg">
                {PAVILION_LANGUAGES.map((lang) => (
                  <button
                    key={lang.id}
                    type="button"
                    className={`topbar-settings__seg-btn topbar-settings__seg-btn--wide${
                      prefs.language === lang.id ? " is-active" : ""
                    }`}
                    onClick={() => updatePrefs({ language: lang.id })}
                  >
                    {lang.label}
                  </button>
                ))}
                <button
                  type="button"
                  className="topbar-settings__accent-win"
                  onClick={() => {
                    void getWindowsAccentColor().then((hex) => {
                      if (hex) updatePrefs({ accent: hex });
                    });
                  }}
                >
                  {t.matchWindowsAccent}
                </button>
              </div>
            </div>

            <div className="settings-section-label">{t.sectionDock}</div>
            <label className="topbar-settings__row">
              <div className="topbar-settings__info">
                <span className="topbar-settings__label">{t.autoHideDock}</span>
                <span className="topbar-settings__desc">{t.autoHideDockDesc}</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={autohide}
                className={`topbar-settings__switch${autohide ? " is-on" : ""}`}
                onClick={toggleAutohide}
              >
                <span className="topbar-settings__thumb" />
              </button>
            </label>

            <label className="topbar-settings__row">
              <div className="topbar-settings__info">
                <span className="topbar-settings__label">{t.dockMagLabel}</span>
                <span className="topbar-settings__desc">{t.dockMagDesc}</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={prefs.dockMagnification}
                className={`topbar-settings__switch${prefs.dockMagnification ? " is-on" : ""}`}
                onClick={() => updatePrefs({ dockMagnification: !prefs.dockMagnification })}
              >
                <span className="topbar-settings__thumb" />
              </button>
            </label>

            <div className="topbar-settings__row">
              <div className="topbar-settings__info">
                <span className="topbar-settings__label">{t.dockSizeLabel}</span>
                <span className="topbar-settings__desc">{t.dockSizeDesc}</span>
              </div>
              <div className="topbar-settings__seg">
                {(
                  [
                    ["compact", "S"],
                    ["normal", "M"],
                    ["large", "L"],
                  ] as const
                ).map(([sizeKey, label]) => (
                  <button
                    key={sizeKey}
                    type="button"
                    className={`topbar-settings__seg-btn${
                      prefs.dockSize === sizeKey ? " is-active" : ""
                    }`}
                    onClick={() => updatePrefs({ dockSize: sizeKey })}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="topbar-settings__row topbar-settings__row--col">
              <div className="topbar-settings__info">
                <span className="topbar-settings__label">{t.animationFpsLabel}</span>
                <span className="topbar-settings__desc">{t.animationFpsDesc}</span>
              </div>
              <div className="topbar-settings__seg">
                {(
                  [
                    [0, t.animationFpsAuto],
                    [60, "60"],
                    [120, "120"],
                    [144, "144"],
                    [165, "165"],
                    [240, "240"],
                  ] as const
                ).map(([fpsVal, label]) => (
                  <button
                    key={fpsVal}
                    type="button"
                    className={`topbar-settings__seg-btn${prefs.animationFps === fpsVal ? " is-active" : ""}`}
                    onClick={() => {
                      updatePrefs({ animationFps: fpsVal });
                      setAnimationFps(fpsVal);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <label className="topbar-settings__row">
              <div className="topbar-settings__info">
                <span className="topbar-settings__label">{t.dockFollowCursor}</span>
                <span className="topbar-settings__desc">{t.dockFollowCursorDesc}</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={prefs.dockFollowCursor}
                className={`topbar-settings__switch${prefs.dockFollowCursor ? " is-on" : ""}`}
                onClick={() => updatePrefs({ dockFollowCursor: !prefs.dockFollowCursor })}
              >
                <span className="topbar-settings__thumb" />
              </button>
            </label>

            <label className="topbar-settings__row">
              <div className="topbar-settings__info">
                <span className="topbar-settings__label">{t.winKeyHookLabel}</span>
                <span className="topbar-settings__desc">{t.winKeyHookHint}</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={prefs.interceptWinKey}
                className={`topbar-settings__switch${prefs.interceptWinKey ? " is-on" : ""}`}
                onClick={() => {
                  const next = !prefs.interceptWinKey;
                  updatePrefs({ interceptWinKey: next });
                  setWinKeyHookEnabled(next);
                }}
              >
                <span className="topbar-settings__thumb" />
              </button>
            </label>

            <div className="settings-section-label">{t.sectionMotionStartup}</div>
            <label className="topbar-settings__row">
              <div className="topbar-settings__info">
                <span className="topbar-settings__label">{t.genieLabel}</span>
                <span className="topbar-settings__desc">{t.genieDesc}</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={prefs.genieEnabled}
                className={`topbar-settings__switch${prefs.genieEnabled ? " is-on" : ""}`}
                onClick={() => updatePrefs({ genieEnabled: !prefs.genieEnabled })}
              >
                <span className="topbar-settings__thumb" />
              </button>
            </label>

            <label className="topbar-settings__row">
              <div className="topbar-settings__info">
                <span className="topbar-settings__label">{t.autostartLabel}</span>
                <span className="topbar-settings__desc">{t.autostartDesc}</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={autostart}
                className={`topbar-settings__switch${autostart ? " is-on" : ""}`}
                onClick={toggleAutostart}
              >
                <span className="topbar-settings__thumb" />
              </button>
            </label>
          </div>
        )}

        {!q && tab === "dock" && (() => {
          const triggerLabel =
            prefs.dockTriggerMode === "dodge"
              ? t.dockTriggerDodge
              : prefs.dockTriggerMode === "always"
                ? t.dockTriggerAlways
                : t.dockTriggerHover;
          const previewIcons = [
            { id: "start", bg: "#2563eb", Icon: LayoutGrid },
            { id: "browser", bg: "#0284c7", Icon: Globe },
            { id: "files", bg: "#10b981", Icon: Folder },
            { id: "terminal", bg: "#7c3aed", Icon: Terminal },
            { id: "editor", bg: "#f59e0b", Icon: FileCode },
            { id: "music", bg: "#e11d48", Icon: Music },
          ];
          const defaultAppRows: Array<{
            key: keyof typeof prefs.defaultApps;
            label: string;
            desc: string;
            bg: string;
            Icon: typeof Globe;
            options: Array<{ value: string; label: string }>;
          }> = [
            {
              key: "browser",
              label: t.dockDefaultBrowser,
              desc: t.dockDefaultBrowserDesc,
              bg: "#2563eb",
              Icon: Globe,
              options: [
                { value: "", label: t.dockDefaultAuto },
                { value: "chrome.exe", label: "Google Chrome" },
                { value: "msedge.exe", label: "Microsoft Edge" },
                { value: "firefox.exe", label: "Mozilla Firefox" },
                { value: "brave.exe", label: "Brave Browser" },
                { value: "zen.exe", label: "Zen Browser" },
              ],
            },
            {
              key: "files",
              label: t.dockDefaultFiles,
              desc: t.dockDefaultFilesDesc,
              bg: "#d97706",
              Icon: Folder,
              options: [
                { value: "", label: t.dockDefaultAuto },
                { value: "explorer.exe", label: "File Explorer" },
                { value: "files.exe", label: "Files App" },
              ],
            },
            {
              key: "terminal",
              label: t.dockDefaultTerminal,
              desc: t.dockDefaultTerminalDesc,
              bg: "#059669",
              Icon: Terminal,
              options: [
                { value: "", label: t.dockDefaultAuto },
                { value: "wt.exe", label: "Windows Terminal" },
                { value: "pwsh.exe", label: "PowerShell 7" },
                { value: "powershell.exe", label: "Windows PowerShell" },
                { value: "cmd.exe", label: "Command Prompt" },
              ],
            },
            {
              key: "music",
              label: t.dockDefaultMusic,
              desc: t.dockDefaultMusicDesc,
              bg: "#be185d",
              Icon: Music,
              options: [
                { value: "", label: t.dockDefaultManual },
                { value: "Spotify.exe", label: "Spotify" },
                { value: "ytm-rs.exe", label: "YouTube Music (ytm-rs)" },
                { value: "AppleMusic.exe", label: "Apple Music" },
              ],
            },
            {
              key: "editor",
              label: t.dockDefaultEditor,
              desc: t.dockDefaultEditorDesc,
              bg: "#0f766e",
              Icon: FileCode,
              options: [
                { value: "", label: t.dockDefaultManual },
                { value: "Code.exe", label: "Visual Studio Code" },
                { value: "notepad.exe", label: "Notepad" },
                { value: "Cursor.exe", label: "Cursor" },
                { value: "Obsidian.exe", label: "Obsidian" },
              ],
            },
          ];

          return (
            <div className="topbar-settings__list">
              <div className="settings-dock-preview">
                <div className="settings-dock-preview__head">
                  <span className="settings-dock-preview__title">{t.dockLivePreviewTitle}</span>
                  <span className="settings-dock-preview__pill">
                    {triggerLabel} {"\u00b7"} {prefs.dockIconPx}px
                    {prefs.dockMagnification ? ` \u2192 ${prefs.dockMaxZoomPx}px` : ""}
                  </span>
                </div>
                <div className="settings-dock-preview__stage" onMouseLeave={() => setPreviewHoverIdx(null)}>
                  <div className="settings-dock-preview__bar">
                    {previewIcons.map((item, idx) => {
                      const dist = previewHoverIdx === null ? 99 : Math.abs(previewHoverIdx - idx);
                      const maxRatio = prefs.dockMagnification
                        ? Math.max(1, prefs.dockMaxZoomPx / Math.max(28, prefs.dockIconPx))
                        : 1;
                      const scale =
                        dist === 0 ? maxRatio : dist === 1 ? 1 + (maxRatio - 1) * 0.45 : 1;
                      const basePx = Math.round(prefs.dockIconPx * 0.86);
                      const IconCmp = item.Icon;
                      return (
                        <div
                          key={item.id}
                          className="settings-dock-preview__icon"
                          onMouseEnter={() => setPreviewHoverIdx(idx)}
                          style={{
                            width: basePx,
                            height: basePx,
                            background: item.bg,
                            transform: `translateY(${dist === 0 ? -6 : dist === 1 ? -2 : 0}px) scale(${scale.toFixed(2)})`,
                          }}
                        >
                          <IconCmp size={Math.round(basePx * 0.52)} color="#ffffff" />
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="settings-section-label">{t.dockTriggerTitle}</div>
              <div className="settings-dock-cards">
                {(
                  [
                    ["dodge", t.dockTriggerDodge, t.dockTriggerDodgeDesc],
                    ["hover", t.dockTriggerHover, t.dockTriggerHoverDesc],
                    ["always", t.dockTriggerAlways, t.dockTriggerAlwaysDesc],
                  ] as Array<[DockTriggerMode, string, string]>
                ).map(([mode, title, desc]) => (
                  <button
                    key={mode}
                    type="button"
                    className={`settings-dock-card${prefs.dockTriggerMode === mode ? " is-active" : ""}`}
                    onClick={() => {
                      updatePrefs({ dockTriggerMode: mode });
                      setDockTriggerMode(mode);
                    }}
                  >
                    <div className={`settings-dock-card__thumb is-${mode}`}>
                      <span className="settings-dock-card__win" />
                      <span className="settings-dock-card__bar" />
                    </div>
                    <span className="settings-dock-card__title">{title}</span>
                    <span className="settings-dock-card__desc">{desc}</span>
                  </button>
                ))}
              </div>

              <div className="topbar-settings__row topbar-settings__row--col">
                <div className="topbar-settings__slider-head">
                  <span className="topbar-settings__label" style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                    <Clock size={14} />
                    {t.dockHideDelayLabel}
                  </span>
                  <span className="settings-dock-val">{prefs.dockHideDelayMs} ms</span>
                </div>
                <span className="topbar-settings__desc" style={{ marginBottom: 4 }}>{t.dockHideDelayDesc}</span>
                <input
                  type="range"
                  min={150}
                  max={1500}
                  step={50}
                  value={prefs.dockHideDelayMs}
                  className="topbar-settings__range"
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    updatePrefs({ dockHideDelayMs: next });
                    setDockHideDelayMs(next);
                  }}
                />
              </div>

              <div className="settings-section-label">{t.dockIconSizingTitle}</div>
              <div className="topbar-settings__row topbar-settings__row--col">
                <div className="topbar-settings__slider-head">
                  <span className="topbar-settings__label" style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                    <Maximize2 size={14} />
                    {t.dockIconPxLabel}
                  </span>
                  <span className="settings-dock-val">{prefs.dockIconPx} px</span>
                </div>
                <input
                  type="range"
                  min={28}
                  max={56}
                  step={2}
                  value={prefs.dockIconPx}
                  className="topbar-settings__range"
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    const nextMax = Math.max(prefs.dockMaxZoomPx, next + 8);
                    updatePrefs({ dockIconPx: next, dockMaxZoomPx: nextMax });
                  }}
                />
              </div>

              <label className="topbar-settings__row">
                <div className="topbar-settings__info">
                  <span className="topbar-settings__label">{t.dockMagLabel}</span>
                  <span className="topbar-settings__desc">{t.dockMagDesc}</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={prefs.dockMagnification}
                  className={`topbar-settings__switch${prefs.dockMagnification ? " is-on" : ""}`}
                  onClick={() => updatePrefs({ dockMagnification: !prefs.dockMagnification })}
                >
                  <span className="topbar-settings__thumb" />
                </button>
              </label>

              <div className="topbar-settings__row topbar-settings__row--col">
                <div className="topbar-settings__slider-head">
                  <span className="topbar-settings__label">{t.dockMaxZoomPxLabel}</span>
                  <span className="settings-dock-val">{prefs.dockMaxZoomPx} px</span>
                </div>
                <input
                  type="range"
                  min={Math.max(40, prefs.dockIconPx + 4)}
                  max={76}
                  step={2}
                  value={Math.max(prefs.dockMaxZoomPx, prefs.dockIconPx + 4)}
                  disabled={!prefs.dockMagnification}
                  className="topbar-settings__range"
                  onChange={(e) => updatePrefs({ dockMaxZoomPx: Number(e.target.value) })}
                />
              </div>

              <div className="settings-section-label">{t.dockDefaultAppsTitle}</div>
              {defaultAppRows.map((row) => {
                const RowIcon = row.Icon;
                const currentVal = prefs.defaultApps?.[row.key] ?? "";
                return (
                  <div key={row.key} className="topbar-settings__row">
                    <div className="settings-dock-app-info">
                      <span className="settings-dock-app-badge" style={{ background: row.bg }}>
                        <RowIcon size={15} color="#ffffff" />
                      </span>
                      <div className="topbar-settings__info">
                        <span className="topbar-settings__label">{row.label}</span>
                        <span className="topbar-settings__desc">{row.desc}</span>
                      </div>
                    </div>
                    <select
                      className="settings-dock-select"
                      value={currentVal}
                      onChange={(e) =>
                        updatePrefs({
                          defaultApps: {
                            ...prefs.defaultApps,
                            [row.key]: e.target.value,
                          },
                        })
                      }
                    >
                      {row.options.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>
          );
        })()}

        {!q && tab === "appearance" && (
          <div className="topbar-settings__list">
            <div className="settings-section-label">{t.sectionThemeGlass}</div>
            <div className="topbar-settings__row topbar-settings__row--col">
              <div className="topbar-settings__info">
                <span className="topbar-settings__label">{t.themePresetsLabel}</span>
                <span className="topbar-settings__desc">{t.themePresetsDesc}</span>
              </div>
              <div className="settings-preset-grid">
                {THEME_PRESETS.map((p) => {
                  const active = prefs.theme === p.theme && prefs.accent.toLowerCase() === p.accent.toLowerCase() && prefs.opacity === p.opacity;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      className={`settings-preset-card${active ? " is-active" : ""}`}
                      onClick={() => updatePrefs({ theme: p.theme, accent: p.accent, opacity: p.opacity })}
                    >
                      <span className="settings-preset-dot" style={{ background: p.accent }} />
                      <span>{p.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="topbar-settings__row">
              <div className="topbar-settings__info">
                <span className="topbar-settings__label">{t.themeLabel}</span>
                <span className="topbar-settings__desc">{t.themeDesc}</span>
              </div>
              <div className="topbar-settings__seg">
                {(
                  [
                    ["dark", t.themeDark],
                    ["glass", t.themeGlass],
                    ["light", t.themeLight],
                  ] as const
                ).map(([themeKey, label]) => (
                  <button
                    key={themeKey}
                    type="button"
                    className={`topbar-settings__seg-btn topbar-settings__seg-btn--wide${
                      prefs.theme === themeKey ? " is-active" : ""
                    }`}
                    onClick={() => updatePrefs({ theme: themeKey })}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="topbar-settings__row">
              <div className="topbar-settings__info">
                <span className="topbar-settings__label">{t.accentLabel}</span>
                <span className="topbar-settings__desc">{t.accentDesc}</span>
              </div>
              <div className="topbar-settings__swatches">
                {PAVILION_ACCENTS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    title={item.id}
                    aria-label={item.id}
                    className={`topbar-settings__swatch${
                      prefs.accent === item.value ? " is-active" : ""
                    }`}
                    style={{ background: item.value }}
                    onClick={() => updatePrefs({ accent: item.value })}
                  />
                ))}
                <label className="settings-color-picker" title={t.customColorLabel}>
                  <input
                    type="color"
                    value={/^#[0-9a-fA-F]{6}$/.test(prefs.accent) ? prefs.accent : "#34c759"}
                    onChange={(e) => updatePrefs({ accent: e.target.value })}
                  />
                  <span>{prefs.accent.toUpperCase()}</span>
                </label>
              </div>
            </div>

            <div className="topbar-settings__row topbar-settings__row--col">
              <div className="topbar-settings__slider-head">
                <span className="topbar-settings__label">{t.opacityLabel}</span>
                <span className="topbar-settings__desc">{prefs.opacity}%</span>
              </div>
              <input
                type="range"
                min={65}
                max={100}
                value={prefs.opacity}
                className="topbar-settings__range"
                onChange={(e) => updatePrefs({ opacity: Number(e.target.value) })}
              />
            </div>

            <div className="topbar-settings__row topbar-settings__row--col">
              <div className="topbar-settings__slider-head">
                <span className="topbar-settings__label">{t.blurLabel}</span>
                <span className="topbar-settings__desc">{prefs.blurPx}px</span>
              </div>
              <input
                type="range"
                min={0}
                max={30}
                value={prefs.blurPx}
                className="topbar-settings__range"
                onChange={(e) => updatePrefs({ blurPx: Number(e.target.value) })}
              />
            </div>

            <div className="topbar-settings__row">
              <div className="topbar-settings__info">
                <span className="topbar-settings__label">{t.topbarScaleLabel}</span>
                <span className="topbar-settings__desc">{t.topbarScaleDesc}</span>
              </div>
              <div className="topbar-settings__seg">
                {(
                  [
                    ["compact", t.scaleCompact],
                    ["normal", t.scaleNormal],
                    ["large", t.scaleLarge],
                  ] as Array<[TopbarScale, string]>
                ).map(([sc, label]) => (
                  <button
                    key={sc}
                    type="button"
                    className={`topbar-settings__seg-btn${prefs.topbarScale === sc ? " is-active" : ""}`}
                    onClick={() => updatePrefs({ topbarScale: sc })}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="topbar-settings__row">
              <div className="topbar-settings__info">
                <span className="topbar-settings__label">{t.mergeTitlebarLabel}</span>
                <span className="topbar-settings__desc">{t.mergeTitlebarDesc}</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={prefs.mergeTitlebar}
                className={`topbar-settings__switch${prefs.mergeTitlebar ? " is-on" : ""}`}
                onClick={() => {
                  const next = !prefs.mergeTitlebar;
                  updatePrefs({ mergeTitlebar: next });
                  setMergeTitlebarEnabled(next);
                }}
              >
                <span className="topbar-settings__thumb" />
              </button>
            </div>

            <div className="topbar-settings__row">
              <div className="topbar-settings__info">
                <span className="topbar-settings__label">{t.autohideTopbarTabbedLabel}</span>
                <span className="topbar-settings__desc">{t.autohideTopbarTabbedDesc}</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={prefs.autohideTopbarTabbed}
                className={`topbar-settings__switch${prefs.autohideTopbarTabbed ? " is-on" : ""}`}
                onClick={() => {
                  const next = !prefs.autohideTopbarTabbed;
                  updatePrefs({ autohideTopbarTabbed: next });
                  setAutohideTopbarTabbed(next);
                }}
              >
                <span className="topbar-settings__thumb" />
              </button>
            </div>

            <div className="topbar-settings__row">
              <div className="topbar-settings__info">
                <span className="topbar-settings__label">{t.dockStyleLabel}</span>
                <span className="topbar-settings__desc">{t.dockStyleDesc}</span>
              </div>
              <div className="topbar-settings__seg">
                {(
                  [
                    ["rounded", t.styleRound],
                    ["pill", t.stylePill],
                    ["minimal", t.styleSharp],
                  ] as const
                ).map(([styleKey, label]) => (
                  <button
                    key={styleKey}
                    type="button"
                    className={`topbar-settings__seg-btn topbar-settings__seg-btn--wide${
                      prefs.dockStyle === styleKey ? " is-active" : ""
                    }`}
                    onClick={() => updatePrefs({ dockStyle: styleKey })}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <label className="topbar-settings__row">
              <div className="topbar-settings__info">
                <span className="topbar-settings__label">{t.clock24hLabel}</span>
                <span className="topbar-settings__desc">{t.clock24hDesc}</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={prefs.clock24h}
                className={`topbar-settings__switch${prefs.clock24h ? " is-on" : ""}`}
                onClick={() => updatePrefs({ clock24h: !prefs.clock24h })}
              >
                <span className="topbar-settings__thumb" />
              </button>
            </label>

            <label className="topbar-settings__row">
              <div className="topbar-settings__info">
                <span className="topbar-settings__label">{t.showDateLabel}</span>
                <span className="topbar-settings__desc">{t.showDateDesc}</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={prefs.showDate}
                className={`topbar-settings__switch${prefs.showDate ? " is-on" : ""}`}
                onClick={() => updatePrefs({ showDate: !prefs.showDate })}
              >
                <span className="topbar-settings__thumb" />
              </button>
            </label>

            <label className="topbar-settings__row">
              <div className="topbar-settings__info">
                <span className="topbar-settings__label">{t.showWeekdayLabel}</span>
                <span className="topbar-settings__desc">{t.showWeekdayDesc}</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={prefs.showWeekday}
                className={`topbar-settings__switch${prefs.showWeekday ? " is-on" : ""}`}
                onClick={() => updatePrefs({ showWeekday: !prefs.showWeekday })}
              >
                <span className="topbar-settings__thumb" />
              </button>
            </label>

            <label className="topbar-settings__row">
              <div className="topbar-settings__info">
                <span className="topbar-settings__label">{t.clockSecondsLabel}</span>
                <span className="topbar-settings__desc">{t.clockSecondsDesc}</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={prefs.clockSeconds}
                className={`topbar-settings__switch${prefs.clockSeconds ? " is-on" : ""}`}
                onClick={() => updatePrefs({ clockSeconds: !prefs.clockSeconds })}
              >
                <span className="topbar-settings__thumb" />
              </button>
            </label>

            <label className="topbar-settings__row">
              <div className="topbar-settings__info">
                <span className="topbar-settings__label">{t.netSpeedLabel}</span>
                <span className="topbar-settings__desc">{t.netSpeedDesc}</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={prefs.showNetworkSpeed}
                className={`topbar-settings__switch${prefs.showNetworkSpeed ? " is-on" : ""}`}
                onClick={() => updatePrefs({ showNetworkSpeed: !prefs.showNetworkSpeed })}
              >
                <span className="topbar-settings__thumb" />
              </button>
            </label>

            <label className="topbar-settings__row">
              <div className="topbar-settings__info">
                <span className="topbar-settings__label">{t.reduceMotionLabel}</span>
                <span className="topbar-settings__desc">{t.reduceMotionDesc}</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={prefs.reduceMotion}
                className={`topbar-settings__switch${prefs.reduceMotion ? " is-on" : ""}`}
                onClick={() => updatePrefs({ reduceMotion: !prefs.reduceMotion })}
              >
                <span className="topbar-settings__thumb" />
              </button>
            </label>

            <div className="settings-subsection-title">{t.topBarWidgetsTitle}</div>
            {(
              [
                ["showActiveApp", t.showActiveAppLabel, t.showActiveAppDesc],
                ["showFocusPill", t.showFocusPillLabel, t.showFocusPillDesc],
                ["showKanaPop", t.showKanaPopLabel, t.showKanaPopDesc],
                ["showWorkspacePill", t.showWorkspacePillLabel, t.showWorkspacePillDesc],
                ["showWindowControls", t.showWindowControlsLabel, t.showWindowControlsDesc],
                ["showQuickNote", t.showQuickNoteLabel, t.showQuickNoteDesc],
              ] as const
            ).map(([key, label, desc]) => (
              <div key={key} className="topbar-settings__row">
                <div className="topbar-settings__info">
                  <span className="topbar-settings__label">{label}</span>
                  <span className="topbar-settings__desc">{desc}</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={prefs[key]}
                  className={`topbar-settings__switch${prefs[key] ? " is-on" : ""}`}
                  onClick={() => updatePrefs({ [key]: !prefs[key] })}
                >
                  <span className="topbar-settings__thumb" />
                </button>
              </div>
            ))}
          </div>
        )}

        {!q && tab === "shortcuts" && (
          <div className="topbar-settings__list">
            <div className="topbar-settings__row topbar-settings__row--col">
              <div className="topbar-settings__info">
                <span className="topbar-settings__label">{t.spotlightHotkeyLabel}</span>
                <span className="topbar-settings__desc">{t.spotlightHotkeyDesc}</span>
              </div>
              <div className="topbar-settings__seg">
                {(
                  [
                    ["alt+space", "Alt + Space"],
                    ["ctrl+space", "Ctrl + Space"],
                    ["ctrl+alt+space", "Ctrl + Alt + Space"],
                    ["off", t.hotkeyOff],
                  ] as Array<[SpotlightHotkeyCombo, string]>
                ).map(([combo, label]) => (
                  <button
                    key={combo}
                    type="button"
                    className={`topbar-settings__seg-btn${prefs.spotlightHotkey === combo ? " is-active" : ""}`}
                    onClick={() => { updatePrefs({ spotlightHotkey: combo }); setSpotlightHotkey(combo); }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="settings-subsection-title">{t.shortcutsRefTitle}</div>
            <div className="settings-shortcut-list">
              <div className="settings-shortcut-row">
                <span>{t.shortcutOpenSpotlight}</span>
                <kbd>{prefs.spotlightHotkey === "off" ? t.hotkeyOff : prefs.spotlightHotkey.split("+").map((s) => s[0].toUpperCase() + s.slice(1)).join(" + ")}</kbd>
              </div>
              <div className="settings-shortcut-row"><span>{t.shortcutQuickMath}</span><kbd>= 24 * 18</kbd></div>
              <div className="settings-shortcut-row"><span>{t.shortcutClosePopover}</span><kbd>Esc</kbd></div>
              <div className="settings-shortcut-row"><span>{t.shortcutWindowControls}</span><kbd>—  □  ×</kbd></div>
            </div>
          </div>
        )}

        {!q && tab === "display" && (() => {
          const selected =
            displays.find((d) => d.name === selectedDisplayName) ??
            displays.find((d) => d.isPrimary) ??
            displays[0] ??
            null;
          return (
            <div className="topbar-settings__list">
              {displays.length > 0 && (() => {
                const minX = Math.min(...displays.map((d) => d.x));
                const minY = Math.min(...displays.map((d) => d.y));
                const maxX = Math.max(...displays.map((d) => d.x + d.width));
                const maxY = Math.max(...displays.map((d) => d.y + d.height));
                const totalW = Math.max(1, maxX - minX);
                const totalH = Math.max(1, maxY - minY);
                return (
                  <div className="settings-displays-stage">
                    <div className="settings-displays-map" aria-label={t.tabDisplay}>
                      {displays.map((d) => {
                        const left = ((d.x - minX) / totalW) * 100;
                        const top = ((d.y - minY) / totalH) * 100;
                        const width = (d.width / totalW) * 100;
                        const height = (d.height / totalH) * 100;
                        const isSelected = selected?.name === d.name;
                        return (
                          <button
                            key={`${d.id}-${d.x}-${d.y}`}
                            type="button"
                            onClick={() => setSelectedDisplayName(d.name)}
                            className={`settings-display-box${d.isPrimary ? " is-primary" : ""}${isSelected ? " is-selected" : ""}`}
                            style={{
                              left: `calc(${left}% + 5px)`,
                              top: `calc(${top}% + 5px)`,
                              width: `calc(${width}% - 10px)`,
                              height: `calc(${height}% - 10px)`,
                            }}
                          >
                            <span className="settings-display-box__bar" />
                            <span className="settings-display-box__id">{d.id}</span>
                            <span className="settings-display-box__res">{d.width}{"\u00d7"}{d.height}</span>
                            <span className="settings-display-box__hz">{d.refreshHz ?? 60} Hz</span>
                            <span className="settings-display-box__dock" />
                          </button>
                        );
                      })}
                    </div>
                    <div className="settings-displays-hint">{t.displayClickHint}</div>
                  </div>
                );
              })()}

              <div className="topbar-settings__row">
                <div className="topbar-settings__info">
                  <span className="topbar-settings__label">{t.tabDisplay} ({displays.length})</span>
                  <span className="topbar-settings__desc">{t.displaySubtitle}</span>
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button type="button" className="topbar-settings__btn" onClick={() => void identifyDisplays()}>
                    {t.displayIdentifyBtn}
                  </button>
                  <button type="button" className="topbar-settings__btn" onClick={refreshDisplays} disabled={displaysLoading}>
                    <RefreshCw size={13} style={{ marginRight: 6, verticalAlign: "-2px" }} />
                    {t.displayRefreshBtn}
                  </button>
                  <button type="button" className="topbar-settings__btn" onClick={() => openExternalUrl("ms-settings:display")}>
                    {t.displayOpenWinSettings}
                  </button>
                </div>
              </div>

              {!selected ? (
                <div className="topbar-settings__row">
                  <span className="topbar-settings__desc">{t.displayNoneFound}</span>
                </div>
              ) : (() => {
                const logW = Math.round(selected.width / (selected.scaleFactor || 1));
                const logH = Math.round(selected.height / (selected.scaleFactor || 1));
                const pct = Math.round((selected.scaleFactor || 1) * 100);
                const hzOptions =
                  selected.availableHz && selected.availableHz.length > 0
                    ? selected.availableHz
                    : [selected.refreshHz ?? 60];
                const curOrient = selected.orientation ?? 0;
                return (
                  <div className="settings-display-card is-focused">
                    <div className="settings-display-card__head">
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <Monitor size={16} />
                        <span className="settings-display-card__name">
                          Display {selected.id} {"\u00b7"} {selected.name}
                        </span>
                      </div>
                      <span className={`settings-display-badge${selected.isPrimary ? " is-primary" : ""}`}>
                        {selected.isPrimary ? t.displayPrimaryBadge : t.displaySecondaryBadge}
                      </span>
                    </div>

                    <div className="settings-display-card__grid settings-display-card__grid--5">
                      <div><span>{t.displayResolutionLabel}</span><strong>{selected.width} {"\u00d7"} {selected.height}</strong></div>
                      <div><span>{t.displayLogicalLabel}</span><strong>{logW} {"\u00d7"} {logH}</strong></div>
                      <div><span>{t.displayScaleLabel}</span><strong>{pct}%</strong></div>
                      <div><span>{t.displayRefreshLabel}</span><strong>{selected.refreshHz ?? 60} Hz</strong></div>
                      <div><span>{t.displayPositionLabel}</span><strong>{selected.x}, {selected.y}</strong></div>
                    </div>

                    <div className="settings-display-controls">
                      <div className="settings-display-ctrl-row">
                        <span className="settings-display-ctrl-lbl">{t.displayRefreshLabel}</span>
                        <div className="topbar-settings__seg">
                          {hzOptions.slice(0, 6).map((hz) => (
                            <button
                              key={hz}
                              type="button"
                              disabled={displayBusy}
                              className={`topbar-settings__seg-btn${(selected.refreshHz ?? 60) === hz ? " is-active" : ""}`}
                              onClick={async () => {
                                if (displayBusy || (selected.refreshHz ?? 60) === hz) return;
                                setDisplayBusy(true);
                                const ok = await setDisplayRefreshRate(selected.name, hz);
                                setDisplayBusy(false);
                                if (ok) refreshDisplays();
                              }}
                            >
                              {hz} Hz
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="settings-display-ctrl-row">
                        <span className="settings-display-ctrl-lbl">{t.displayOrientationLabel}</span>
                        <div className="topbar-settings__seg">
                          {(
                            [
                              [0, t.displayOrientLandscape],
                              [1, t.displayOrientPortrait],
                              [2, t.displayOrientLandscapeFlip],
                              [3, t.displayOrientPortraitFlip],
                            ] as const
                          ).map(([ori, label]) => (
                            <button
                              key={ori}
                              type="button"
                              disabled={displayBusy}
                              className={`topbar-settings__seg-btn${curOrient === ori ? " is-active" : ""}`}
                              onClick={async () => {
                                if (displayBusy || curOrient === ori) return;
                                setDisplayBusy(true);
                                const ok = await setDisplayOrientation(selected.name, ori);
                                setDisplayBusy(false);
                                if (ok) refreshDisplays();
                              }}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {screenBrightness !== null && (
                <div className="topbar-settings__row topbar-settings__row--col">
                  <div className="topbar-settings__slider-head">
                    <span className="topbar-settings__label">{t.displayBrightnessLabel}</span>
                    <span className="settings-dock-val">{screenBrightness}%</span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={100}
                    value={screenBrightness}
                    className="topbar-settings__range"
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setScreenBrightness(val);
                      setBrightness(val);
                    }}
                  />
                </div>
              )}

              <div className="topbar-settings__row topbar-settings__row--col">
                <div className="topbar-settings__info">
                  <span className="topbar-settings__label">{t.animationFpsLabel}</span>
                  <span className="topbar-settings__desc">{t.animationFpsDesc}</span>
                </div>
                <div className="topbar-settings__seg">
                  {(
                    [
                      [0, t.animationFpsAuto],
                      [60, "60"],
                      [120, "120"],
                      [144, "144"],
                      [165, "165"],
                      [240, "240"],
                    ] as const
                  ).map(([fpsVal, label]) => (
                    <button
                      key={fpsVal}
                      type="button"
                      className={`topbar-settings__seg-btn${prefs.animationFps === fpsVal ? " is-active" : ""}`}
                      onClick={() => {
                        updatePrefs({ animationFps: fpsVal });
                        setAnimationFps(fpsVal);
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="topbar-settings__row">
                <div className="topbar-settings__info">
                  <span className="topbar-settings__label">{t.dockFollowCursor}</span>
                  <span className="topbar-settings__desc">{t.dockFollowCursorDesc}</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={prefs.dockFollowCursor}
                  className={`topbar-settings__switch${prefs.dockFollowCursor ? " is-on" : ""}`}
                  onClick={() => {
                    const next = !prefs.dockFollowCursor;
                    updatePrefs({ dockFollowCursor: next });
                    setDockFollowCursor(next);
                  }}
                >
                  <span className="topbar-settings__thumb" />
                </button>
              </label>

              <div className="topbar-settings__row">
                <div className="topbar-settings__info">
                  <span className="topbar-settings__label">Windows Quick Display</span>
                  <span className="topbar-settings__desc">Night Light, HDR & color profiles</span>
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button type="button" className="topbar-settings__btn" onClick={() => openExternalUrl("ms-settings:nightlight")}>
                    {t.displayNightLightBtn}
                  </button>
                  <button type="button" className="topbar-settings__btn" onClick={() => openExternalUrl("ms-settings:display-advancedgraphics")}>
                    {t.displayHdrBtn}
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

        {!q && tab === "system" && (
          <div className="topbar-settings__list">
            <div className="topbar-settings__row">
              <div className="topbar-settings__info">
                <span className="topbar-settings__label">{t.diagnosticsLabel}</span>
                <span className="topbar-settings__desc">{t.diagnosticsDesc(appVersion, diagRes, diagDpr)}</span>
              </div>
              <button type="button" className="topbar-settings__btn" onClick={() => openJapaneseWindow()}>
                {t.openKanaPopBtn}
              </button>
            </div>
            <div className="topbar-settings__row">
              <div className="topbar-settings__info">
                <span className="topbar-settings__label">
                  {t.updatesLabel} (v{appVersion})
                </span>
                <span className="topbar-settings__desc">{t.updatesDesc}</span>
              </div>
              <button
                type="button"
                className="topbar-settings__btn"
                onClick={() => openExternalUrl("https://github.com/Sankreaa/Pavilion-Space")}
              >
                {t.checkUpdatesBtn}
              </button>
            </div>

            <div className="topbar-settings__row">
              <div className="topbar-settings__info">
                <span className="topbar-settings__label">{t.trimRamLabel}</span>
                <span className="topbar-settings__desc">{t.trimRamDesc}</span>
              </div>
              <button
                type="button"
                className="topbar-settings__btn"
                disabled={ramCleaning}
                onClick={async () => {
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
                }}
              >
                {ramCleaning ? t.cleaningRam : (ramCleanMsg ?? t.cleanRamBtn)}
              </button>
            </div>

            <label className="topbar-settings__row">
              <div className="topbar-settings__info">
                <span className="topbar-settings__label">{t.hideCustomTitlebarLabel}</span>
                <span className="topbar-settings__desc">{t.hideCustomTitlebarDesc}</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={prefs.customTitlebarTuckEnabled}
                className={`topbar-settings__switch${prefs.customTitlebarTuckEnabled ? " is-on" : ""}`}
                onClick={() => {
                  const next = !prefs.customTitlebarTuckEnabled;
                  updatePrefs({ customTitlebarTuckEnabled: next });
                  setCustomTitlebarTuckConfig(next, prefs.customTitlebarTuckApps, prefs.customTitlebarTuckHeight);
                }}
              >
                <span className="topbar-settings__thumb" />
              </button>
            </label>

            {prefs.customTitlebarTuckEnabled && (
              <>
                <div className="topbar-settings__row">
                  <div className="topbar-settings__info">
                    <span className="topbar-settings__label">{t.customTitlebarOffsetLabel}</span>
                    <span className="topbar-settings__desc">{t.customTitlebarOffsetDesc}</span>
                  </div>
                  <div className="topbar-settings__slider-wrap">
                    <input
                      type="range"
                      min={24}
                      max={60}
                      step={1}
                      value={prefs.customTitlebarTuckHeight}
                      onChange={(e) => {
                        const next = Number(e.target.value);
                        updatePrefs({ customTitlebarTuckHeight: next });
                        setCustomTitlebarTuckConfig(prefs.customTitlebarTuckEnabled, prefs.customTitlebarTuckApps, next);
                      }}
                    />
                    <span className="topbar-settings__val">{prefs.customTitlebarTuckHeight}px</span>
                  </div>
                </div>

                <div className="topbar-settings__row topbar-settings__row--col">
                  <div className="topbar-settings__info">
                    <span className="topbar-settings__label">{t.customTitlebarAppsLabel}</span>
                    <span className="topbar-settings__desc">{t.customTitlebarAppsDesc}</span>
                  </div>
                  <div className="settings-excl-row">
                    <input
                      type="text"
                      className="settings-excl-input"
                      value={tuckInput}
                      onChange={(e) => setTuckInput(e.target.value)}
                      onKeyDown={(e) => { if (e.key === "Enter") addTuckApp(); }}
                      placeholder={t.customTitlebarAppsPlaceholder}
                    />
                    <button type="button" className="topbar-settings__btn" onClick={addTuckApp}>{t.addBtn}</button>
                  </div>
                  <div className="settings-excl-chips">
                    {prefs.customTitlebarTuckApps.length === 0 ? (
                      <span className="topbar-settings__desc">{t.noCustomTitlebarApps}</span>
                    ) : (
                      prefs.customTitlebarTuckApps.map((appName) => (
                        <span key={appName} className="settings-excl-chip">
                          <span>{appName}</span>
                          <button type="button" onClick={() => removeTuckApp(appName)} aria-label={`Remove ${appName}`}>
                            <X size={11} />
                          </button>
                        </span>
                      ))
                    )}
                  </div>
                </div>
              </>
            )}
            <div className="topbar-settings__row topbar-settings__row--col">
              <div className="topbar-settings__info">
                <span className="topbar-settings__label">{t.titlebarExclusionsLabel}</span>
                <span className="topbar-settings__desc">{t.titlebarExclusionsDesc}</span>
              </div>
              <div className="settings-excl-row">
                <input
                  type="text"
                  className="settings-excl-input"
                  value={exclInput}
                  onChange={(e) => setExclInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") addExclusion(); }}
                  placeholder={t.titlebarExclusionsPlaceholder}
                />
                <button type="button" className="topbar-settings__btn" onClick={addExclusion}>{t.addBtn}</button>
              </div>
              <div className="settings-excl-chips">
                {prefs.titlebarExcludedApps.length === 0 ? (
                  <span className="topbar-settings__desc">{t.noExclusionsYet}</span>
                ) : (
                  prefs.titlebarExcludedApps.map((appName) => (
                    <span key={appName} className="settings-excl-chip">
                      <span>{appName}</span>
                      <button type="button" onClick={() => removeExclusion(appName)} aria-label={`Remove ${appName}`}>
                        <X size={11} />
                      </button>
                    </span>
                  ))
                )}
              </div>
            </div>

            <label className="topbar-settings__row">
              <div className="topbar-settings__info">
                <span className="topbar-settings__label">{t.hideTaskbarLabel}</span>
                <span className="topbar-settings__desc">{t.hideTaskbarDesc}</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={taskbarHidden}
                className={`topbar-settings__switch${taskbarHidden ? " is-on" : ""}`}
                onClick={toggleTaskbarHidden}
              >
                <span className="topbar-settings__thumb" />
              </button>
            </label>

            <div className="topbar-settings__row">
              <div className="topbar-settings__info">
                <span className="topbar-settings__label">{t.genieSpeedLabel}</span>
                <span className="topbar-settings__desc">{t.genieSpeedDesc}</span>
              </div>
              <div className="topbar-settings__seg">
                {(
                  [
                    [280, t.speedFast],
                    [410, t.speedNormal],
                    [550, t.speedSmooth],
                  ] as const
                ).map(([ms, label]) => (
                  <button
                    key={ms}
                    type="button"
                    className={`topbar-settings__seg-btn topbar-settings__seg-btn--wide${
                      prefs.genieDurationMs === ms ? " is-active" : ""
                    }`}
                    onClick={() => updatePrefs({ genieDurationMs: ms })}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="topbar-settings__row">
              <div className="topbar-settings__info">
                <span className="topbar-settings__label">{t.dockDelayLabel}</span>
                <span className="topbar-settings__desc">{t.dockDelayDesc}</span>
              </div>
              <div className="topbar-settings__seg">
                {(
                  [
                    [0, t.delayInstant],
                    [150, "150ms"],
                  ] as const
                ).map(([ms, label]) => (
                  <button
                    key={ms}
                    type="button"
                    className={`topbar-settings__seg-btn topbar-settings__seg-btn--wide${
                      prefs.dockShowDelayMs === ms ? " is-active" : ""
                    }`}
                    onClick={() => updatePrefs({ dockShowDelayMs: ms })}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <label className="topbar-settings__row">
              <div className="topbar-settings__info">
                <span className="topbar-settings__label">{t.showNowPlayingLabel}</span>
                <span className="topbar-settings__desc">{t.showNowPlayingDesc}</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={prefs.showNowPlaying}
                className={`topbar-settings__switch${prefs.showNowPlaying ? " is-on" : ""}`}
                onClick={() => updatePrefs({ showNowPlaying: !prefs.showNowPlaying })}
              >
                <span className="topbar-settings__thumb" />
              </button>
            </label>

            <div className="topbar-settings__row topbar-settings__row--col">
              <div className="topbar-settings__slider-head">
                <span className="topbar-settings__label">{t.backupSection}</span>
                <span className="topbar-settings__desc">
                  {folderBackupMsg ?? `${t.backupLastAt}: ${prefs.lastBackupAt > 0 ? new Date(prefs.lastBackupAt).toLocaleString() : t.backupNever}`}
                </span>
              </div>
              <div style={{ display: "flex", gap: 8, width: "100%", alignItems: "center" }}>
                <input
                  type="text"
                  className="topbar-settings__input"
                  style={{ flex: 1, minWidth: 0 }}
                  value={prefs.backupDir}
                  placeholder={t.backupFolderPlaceholder}
                  onChange={(e) => updatePrefs({ backupDir: e.target.value })}
                />
                <button
                  type="button"
                  className="topbar-settings__btn"
                  disabled={folderBackupBusy}
                  onClick={async () => {
                    if (folderBackupBusy) return;
                    setFolderBackupBusy(true);
                    setFolderBackupMsg(null);
                    try {
                      const saved = await exportPavilionBackup(prefs.backupDir);
                      updatePrefs({ lastBackupAt: Date.now() });
                      setFolderBackupMsg(saved ? `${t.backupFolderSaved}: ${saved}` : t.backupFolderSaved);
                    } catch (err) {
                      setFolderBackupMsg(String(err));
                    } finally {
                      setFolderBackupBusy(false);
                    }
                  }}
                >
                  {folderBackupBusy ? t.backupRunning : t.backupNow}
                </button>
              </div>
              <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", marginTop: 6, gap: 12 }}>
                <div className="topbar-settings__info">
                  <span className="topbar-settings__label" style={{ fontSize: 12.5 }}>{t.backupAutoDaily}</span>
                  <span className="topbar-settings__desc">{t.backupAutoDailyDesc}</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={prefs.autoBackupDaily}
                  className={`topbar-settings__switch${prefs.autoBackupDaily ? " is-on" : ""}`}
                  onClick={() => updatePrefs({ autoBackupDaily: !prefs.autoBackupDaily })}
                >
                  <span className="topbar-settings__thumb" />
                </button>
              </label>
            </div>

            <div className="topbar-settings__row topbar-settings__row--col">
              <div className="topbar-settings__slider-head">
                <span className="topbar-settings__label">{t.backupLabel}</span>
                <span className="topbar-settings__desc">{backupNotice ?? t.backupFormat}</span>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button
                  type="button"
                  className="topbar-settings__action"
                  onClick={() => {
                    const blob = new Blob([JSON.stringify(prefs, null, 2)], {
                      type: "application/json",
                    });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = "pavilion-settings.json";
                    a.click();
                    URL.revokeObjectURL(url);
                    setBackupNotice(t.backupFolderSaved);
                    window.setTimeout(() => setBackupNotice(null), 2000);
                  }}
                >
                  {t.exportJson}
                </button>
                <button
                  type="button"
                  className="topbar-settings__action"
                  onClick={() => {
                    const input = document.createElement("input");
                    input.type = "file";
                    input.accept = "application/json,.json";
                    input.onchange = () => {
                      const file = input.files?.[0];
                      if (!file) return;
                      void file.text().then((txt) => {
                        try {
                          const parsed = JSON.parse(txt) as Partial<typeof prefs>;
                          updatePrefs(parsed);
                          setBackupNotice(t.backupLoaded);
                        } catch {
                          setBackupNotice(t.backupInvalid);
                        }
                        window.setTimeout(() => setBackupNotice(null), 2200);
                      });
                    };
                    input.click();
                  }}
                >
                  {t.importJson}
                </button>
              </div>
            </div>

            <div className="topbar-settings__row">
              <div className="topbar-settings__info">
                <span className="topbar-settings__label">{t.restartLabel}</span>
                <span className="topbar-settings__desc">{t.restartDesc}</span>
              </div>
              <button
                type="button"
                className="topbar-settings__action"
                style={{ flex: "none", padding: "6px 14px" }}
                onClick={restartPavilion}
              >
                {t.restartBtn}
              </button>
            </div>
          </div>
        )}
        </div>
      </main>

      <aside className="settings-app__inspector">
        <div className="settings-inspector__head">
          <div className="settings-inspector__title">{t.livePreviewLabel}</div>
          <div className="settings-inspector__sub">v{appVersion} &middot; Updates live</div>
        </div>

        <div className="settings-live-preview" aria-label={t.livePreviewLabel}>
          <div
            className="settings-live-preview__bar"
            style={{
              background:
                prefs.theme === "light"
                  ? `rgba(246,246,248,${prefs.opacity / 100})`
                  : prefs.theme === "glass"
                    ? `rgba(16,18,24,${Math.min(0.84, (prefs.opacity / 100) * 0.82)})`
                    : `rgba(0,0,0,${prefs.opacity / 100})`,
              color: prefs.theme === "light" ? "#141418" : "#ffffff",
              backdropFilter: `blur(${prefs.blurPx}px)`,
            }}
          >
            <span className="settings-live-preview__left">
              <span className="settings-live-preview__dot" style={{ background: prefs.accent }} />
              {prefs.showActiveApp && <span>Finder</span>}
            </span>
            <span className="settings-live-preview__right">
              {prefs.showKanaPop && <span>{"\u3042"}</span>}
              <span>
                {prefs.clock24h ? "14:05" : "2:05 PM"}
                {prefs.clockSeconds ? ":09" : ""}
              </span>
            </span>
          </div>
          <div className="settings-live-preview__win" />
          <div
            className="settings-live-preview__dock"
            style={{
              borderRadius: prefs.dockStyle === "pill" ? 999 : prefs.dockStyle === "minimal" ? 5 : 9,
              background:
                prefs.theme === "light"
                  ? `rgba(244,244,248,${prefs.opacity / 100})`
                  : `rgba(16,18,24,${Math.min(0.92, prefs.opacity / 100)})`,
              backdropFilter: `blur(${prefs.blurPx}px)`,
              transform:
                prefs.dockSize === "large"
                  ? "scale(1.1)"
                  : prefs.dockSize === "compact"
                    ? "scale(0.92)"
                    : "scale(1)",
            }}
          >
            <span style={{ background: prefs.accent }} />
            <span style={{ background: "#60a5fa" }} />
            <span style={{ background: "#fbbf24" }} />
            <span style={{ background: "#f472b6" }} />
          </div>
        </div>

        <div className="settings-inspector__kv">
          <div className="settings-inspector__row">
            <span>{t.languageLabel}</span>
            <strong>{currentLangLabel}</strong>
          </div>
          <div className="settings-inspector__row">
            <span>{t.themeLabel}</span>
            <strong>{themeLabelVal}</strong>
          </div>
          <div className="settings-inspector__row">
            <span>{t.accentLabel}</span>
            <strong>{prefs.accent.toUpperCase()}</strong>
          </div>
          <div className="settings-inspector__row">
            <span>{t.dockSizeLabel}</span>
            <strong>{dockSizeLabelVal}</strong>
          </div>
          <div className="settings-inspector__row">
            <span>{t.summaryAutoHide}</span>
            <strong>{autohide ? t.on : t.off}</strong>
          </div>
          <div className="settings-inspector__row">
            <span>{t.opacityLabel}</span>
            <strong>{prefs.opacity}%</strong>
          </div>
          <div className="settings-inspector__row">
            <span>{t.blurLabel}</span>
            <strong>{prefs.blurPx}px</strong>
          </div>
          <div className="settings-inspector__row">
            <span>{t.summarySpotlight}</span>
            <strong>{hotkeyLabelVal}</strong>
          </div>
        </div>

        <div className="settings-inspector__footer">
          <div className="settings-inspector__btn-row">
            <button type="button" className="settings-inspector__btn" onClick={resetCurrentTab}>
              {t.resetTabBtn}
            </button>
            <button type="button" className="settings-inspector__btn" onClick={resetAllSettings}>
              {t.resetDefault}
            </button>
          </div>
          <button
            type="button"
            className="settings-inspector__btn is-danger"
            onClick={quitPavilion}
          >
            {t.quitPavilionBtn}
          </button>
        </div>
      </aside>
    </div>
  );
}
