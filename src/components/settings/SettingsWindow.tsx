import { useEffect, useState } from "react";
import { Palette, RotateCcw, Sliders, Cpu, Power, Keyboard, Search, X } from "lucide-react";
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
  setGenieDurationMs,
  setGenieEnabled,
  setTaskbarHidden,
  setAutohideTopbarTabbed,
  setMergeTitlebarEnabled,
  getAppVersion,
  getWindowsAccentColor,
  openExternalUrl,
  setSpotlightHotkey,
  setTitlebarExcludedApps,
  trimMemoryNow,
  usePavilionPrefs,
  type PavilionTheme,
  type SpotlightHotkeyCombo,
  type TopbarScale,
} from "../../hooks/useSystem";

type TabId = "general" | "appearance" | "shortcuts" | "system";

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
  const [searchQuery, setSearchQuery] = useState("");
  const [ramTrimmed, setRamTrimmed] = useState(false);
  const [exclInput, setExclInput] = useState("");

  useEffect(() => {
    void getAutohideDock().then(setAutohide);
    void getAppVersion().then(setAppVersion);
    void getAutostart().then(setAutostartState);
    void getTaskbarHidden().then(setTaskbarHiddenState);
    setGenieEnabled(prefs.genieEnabled);
    setGenieDurationMs(prefs.genieDurationMs);
    setDockShowDelayMs(prefs.dockShowDelayMs);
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

  const resetCurrentTab = () => {
    const d = DEFAULT_PAVILION_PREFS;
    if (tab === "general") {
      updatePrefs({ language: d.language, dockMagnification: d.dockMagnification, dockSize: d.dockSize, genieEnabled: d.genieEnabled });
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
      updatePrefs({ genieDurationMs: d.genieDurationMs, dockShowDelayMs: d.dockShowDelayMs, titlebarExcludedApps: d.titlebarExcludedApps });
      setGenieDurationMs(d.genieDurationMs);
      setDockShowDelayMs(d.dockShowDelayMs);
      setTitlebarExcludedApps(d.titlebarExcludedApps);
    }
  };

  const diagRes = `${window.screen.width}x${window.screen.height}`;
  const diagDpr = (window.devicePixelRatio || 1).toFixed(1).replace(/\.0$/, "");

  return (
    <div className="settings-app">
      <aside className="settings-app__sidebar">
        <div className="settings-app__brand">
          <div className="settings-app__title">{t.settingsHeading}</div>
          <div className="settings-app__ver">Desktop Shell v{appVersion}</div>
        </div>

        <div className="settings-app__search">
          <Search size={13} />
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

        <nav className="settings-app__nav" aria-label={t.settingsHeading}>
          <button
            type="button"
            className={`settings-app__nav-btn${tab === "general" ? " is-active" : ""}`}
            onClick={() => { setSearchQuery(""); setTab("general"); }}
          >
            <Sliders size={15} />
            <span>{t.tabGeneral}</span>
          </button>
          <button
            type="button"
            className={`settings-app__nav-btn${tab === "appearance" ? " is-active" : ""}`}
            onClick={() => { setSearchQuery(""); setTab("appearance"); }}
          >
            <Palette size={15} />
            <span>{t.tabAppearance}</span>
          </button>
          <button
            type="button"
            className={`settings-app__nav-btn${tab === "shortcuts" ? " is-active" : ""}`}
            onClick={() => { setSearchQuery(""); setTab("shortcuts"); }}
          >
            <Keyboard size={15} />
            <span>{t.tabShortcuts}</span>
          </button>
          <button
            type="button"
            className={`settings-app__nav-btn${tab === "system" ? " is-active" : ""}`}
            onClick={() => { setSearchQuery(""); setTab("system"); }}
          >
            <Cpu size={15} />
            <span>{t.tabSystem}</span>
          </button>
        </nav>

        <div className="settings-app__side-footer">
          <button
            type="button"
            className="settings-app__side-action"
            onClick={() => {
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
            }}
          >
            <RotateCcw size={13} />
            <span>{t.resetDefault}</span>
          </button>
          <button
            type="button"
            className="settings-app__side-action is-danger"
            onClick={quitPavilion}
          >
            <Power size={13} />
            <span>{t.quitPavilionBtn}</span>
          </button>
        </div>
      </aside>

      <main className="settings-app__main">
        <header className="settings-app__header">
          <h1 className="settings-app__heading">
            {q ? t.searchSettingsPlaceholder.replace("...", "") : tab === "general" ? t.tabGeneral : tab === "appearance" ? t.tabAppearance : tab === "shortcuts" ? t.tabShortcuts : t.tabSystem}
          </h1>
          {!q && (
            <button type="button" className="settings-tab-reset" onClick={resetCurrentTab} title={t.resetTabBtn}>
              <RotateCcw size={12} />
              <span>{t.resetTabBtn}</span>
            </button>
          )}
        </header>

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

        {!q && tab === "appearance" && (
          <div className="topbar-settings__list">
            <div className="settings-live-preview" aria-label={t.livePreviewLabel}>
              <div
                className="settings-live-preview__bar"
                style={{
                  background: prefs.theme === "light" ? `rgba(246,246,248,${prefs.opacity/100})` : prefs.theme === "glass" ? `rgba(16,18,24,${Math.min(0.84,(prefs.opacity/100)*0.82)})` : `rgba(0,0,0,${prefs.opacity/100})`,
                  color: prefs.theme === "light" ? "#141418" : "#ffffff",
                  backdropFilter: `blur(${prefs.blurPx}px)`,
                }}
              >
                <span className="settings-live-preview__left">
                  <span className="settings-live-preview__dot" style={{ background: prefs.accent }} />
                  {prefs.showActiveApp && <span>Finder</span>}
                </span>
                <span className="settings-live-preview__right">
                  {prefs.showKanaPop && <span>あ</span>}
                  <span>{prefs.clock24h ? "14:05" : "2:05 PM"}{prefs.clockSeconds ? ":09" : ""}</span>
                </span>
              </div>
              <div
                className="settings-live-preview__dock"
                style={{
                  borderRadius: prefs.dockStyle === "pill" ? 999 : prefs.dockStyle === "minimal" ? 5 : 9,
                  background: prefs.theme === "light" ? `rgba(244,244,248,${prefs.opacity/100})` : `rgba(16,18,24,${Math.min(0.92,prefs.opacity/100)})`,
                  backdropFilter: `blur(${prefs.blurPx}px)`,
                }}
              >
                <span style={{ background: prefs.accent }} />
                <span style={{ background: "#60a5fa" }} />
                <span style={{ background: "#fbbf24" }} />
                <span style={{ background: "#f472b6" }} />
              </div>
            </div>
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
                onClick={() => { trimMemoryNow(); setRamTrimmed(true); window.setTimeout(() => setRamTrimmed(false), 1800); }}
              >
                {ramTrimmed ? t.trimRamDone : t.trimRamBtn}
              </button>
            </div>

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
                    setBackupNotice(t.backupSaved);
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
      </main>
    </div>
  );
}
