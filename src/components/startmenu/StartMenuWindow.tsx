import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import {
  FileText,
  FolderOpen,
  Home,
  Image as ImageIcon,
  Lock,
  Moon,
  Power,
  RotateCw,
  Search,
  Settings,
  LogOut,
} from "lucide-react";
import {
  getPathIcons,
  getStartMenuApps,
  getStartMenuProfile,
  hideStartMenuWindow,
  launchFilePath,
  openSettingsWindow,
  openUserFolder,
  quitPavilion,
  triggerPowerAction,
  usePavilionPrefs,
  type StartMenuApp,
  type StartMenuProfile,
} from "../../hooks/useSystem";
import { getTranslations } from "../../i18n/translations";

type RailTab = "home" | "documents" | "pictures";

const PINS_KEY = "pavilion.startMenuPins.v1";

interface TilePalette {
  bg: string;
  fg: string;
  darkBg: string;
  darkFg: string;
}

const PASTEL_PALETTES: TilePalette[] = [
  { bg: "#dbeafe", fg: "#1d4ed8", darkBg: "rgba(59, 130, 246, 0.22)", darkFg: "#93c5fd" },
  { bg: "#dcfce7", fg: "#15803d", darkBg: "rgba(34, 197, 94, 0.22)", darkFg: "#86efac" },
  { bg: "#fee2e2", fg: "#b91c1c", darkBg: "rgba(239, 68, 68, 0.22)", darkFg: "#fca5a5" },
  { bg: "#e0e7ff", fg: "#4338ca", darkBg: "rgba(99, 102, 241, 0.22)", darkFg: "#a5b4fc" },
  { bg: "#ccfbf1", fg: "#0f766e", darkBg: "rgba(20, 184, 166, 0.22)", darkFg: "#5eead4" },
  { bg: "#fef3c7", fg: "#b45309", darkBg: "rgba(245, 158, 11, 0.22)", darkFg: "#fcd34d" },
  { bg: "#f3e8ff", fg: "#7e22ce", darkBg: "rgba(168, 85, 247, 0.22)", darkFg: "#d8b4fe" },
  { bg: "#fce7f3", fg: "#be185d", darkBg: "rgba(236, 72, 153, 0.22)", darkFg: "#f9a8d4" },
  { bg: "#e5e7eb", fg: "#374151", darkBg: "rgba(148, 163, 184, 0.22)", darkFg: "#cbd5e1" },
];

function hashString(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = (h * 31 + s.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

function getMonogram(name: string): string {
  const cleaned = name.replace(/[^a-zA-Z0-9 ]+/g, " ").trim();
  if (!cleaned) return name.slice(0, 2).toUpperCase() || "A";
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).replace(/[^a-zA-Z0-9]/g, "").slice(0, 2);
  }
  const word = parts[0];
  if (word.length <= 2) return word.toUpperCase();
  return word[0].toUpperCase() + word[1].toLowerCase();
}

function getTilePalette(name: string, isDark: boolean): { background: string; color: string } {
  const pal = PASTEL_PALETTES[hashString(name.toLowerCase()) % PASTEL_PALETTES.length];
  return isDark
    ? { background: pal.darkBg, color: pal.darkFg }
    : { background: pal.bg, color: pal.fg };
}

function loadPinnedPaths(): string[] | null {
  try {
    const raw = window.localStorage.getItem(PINS_KEY);
    if (!raw) return null;
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.filter((x) => typeof x === "string") : null;
  } catch {
    return null;
  }
}

function savePinnedPaths(paths: string[]): void {
  try {
    window.localStorage.setItem(PINS_KEY, JSON.stringify(paths));
  } catch {
    // ignore
  }
}

function formatRelative(secs: number, recentlyAdded: string): string {
  if (!secs) return recentlyAdded;
  const diff = Math.max(0, Math.floor(Date.now() / 1000) - secs);
  if (diff < 60) return "Just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  const days = Math.floor(diff / 86400);
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days}d ago`;
  return new Date(secs * 1000).toLocaleDateString();
}


const ICON_MAP_CACHE = new Map<string, string | null>();
const ICON_INFLIGHT = new Set<string>();

function renderTileIcon(
  name: string,
  path: string,
  sizeClass: string,
  isDark: boolean,
  icons: Record<string, string | null>,
) {
  const icon = icons[path] ?? ICON_MAP_CACHE.get(path) ?? null;
  if (icon) {
    return (
      <span className={`sm-tile-icon ${sizeClass} has-img`.trim()}>
        <img src={icon} alt="" className="sm-real-icon" draggable={false} />
      </span>
    );
  }
  const pal = getTilePalette(name, isDark);
  return (
    <span className={`sm-tile-icon ${sizeClass}`.trim()} style={pal}>
      {getMonogram(name)}
    </span>
  );
}

interface CtxMenu {
  app: StartMenuApp;
  x: number;
  y: number;
}

export function StartMenuWindow() {
  const [prefs] = usePavilionPrefs();
  const isDark = prefs.theme === "dark" || prefs.theme === "glass";
  const t = getTranslations(prefs.language);

  const [railTab, setRailTab] = useState<RailTab>("home");
  const [query, setQuery] = useState("");
  const [apps, setApps] = useState<StartMenuApp[]>([]);
  const [profile, setProfile] = useState<StartMenuProfile>({ username: "User", recent: [] });
  const [pinnedPaths, setPinnedPaths] = useState<string[] | null>(() => loadPinnedPaths());
  const [showAllPinned, setShowAllPinned] = useState(true);
  const [showAllRecent, setShowAllRecent] = useState(false);
  const [powerOpen, setPowerOpen] = useState(false);
  const [ctxMenu, setCtxMenu] = useState<CtxMenu | null>(null);
  const [icons, setIcons] = useState<Record<string, string | null>>(() => Object.fromEntries(ICON_MAP_CACHE));
  const searchRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    void getStartMenuApps().then((list) => {
      setApps(list);
      setPinnedPaths((prev) => (prev === null ? list.slice(0, 32).map((a) => a.path) : prev));
    });
    void getStartMenuProfile().then(setProfile);
  }, []);

  useEffect(() => {
    let blurTimer: number | undefined;
    const onFocus = () => {
      if (blurTimer !== undefined) {
        window.clearTimeout(blurTimer);
        blurTimer = undefined;
      }
      searchRef.current?.focus();
      void getStartMenuProfile().then(setProfile);
    };
    const onBlur = () => {
      setPowerOpen(false);
      setCtxMenu(null);
      if (blurTimer !== undefined) window.clearTimeout(blurTimer);
      blurTimer = window.setTimeout(() => {
        if (!document.hasFocus()) hideStartMenuWindow();
      }, 120);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (ctxMenu) {
          setCtxMenu(null);
        } else if (powerOpen) {
          setPowerOpen(false);
        } else {
          hideStartMenuWindow();
        }
      }
    };
    window.addEventListener("focus", onFocus);
    window.addEventListener("blur", onBlur);
    window.addEventListener("keydown", onKey);
    window.setTimeout(() => searchRef.current?.focus(), 40);
    return () => {
      if (blurTimer !== undefined) window.clearTimeout(blurTimer);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("keydown", onKey);
    };
  }, [ctxMenu, powerOpen]);

  const togglePin = useCallback((app: StartMenuApp) => {
    setPinnedPaths((prev) => {
      const cur = prev ?? [];
      const next = cur.includes(app.path)
        ? cur.filter((p) => p !== app.path)
        : [...cur, app.path];
      savePinnedPaths(next);
      return next;
    });
    setCtxMenu(null);
  }, []);

  const handleLaunch = useCallback((path: string) => {
    setQuery("");
    setPowerOpen(false);
    setCtxMenu(null);
    launchFilePath(path);
    hideStartMenuWindow();
  }, []);

  const handleContext = useCallback((e: MouseEvent, app: StartMenuApp) => {
    e.preventDefault();
    e.stopPropagation();
    const x = Math.min(e.clientX, window.innerWidth - 180);
    const y = Math.min(e.clientY, window.innerHeight - 60);
    setCtxMenu({ app, x, y });
  }, []);

  const q = query.trim().toLowerCase();

  const pinnedApps = useMemo(() => {
    const map = new Map(apps.map((a) => [a.path, a]));
    const list = (pinnedPaths ?? []).map((p) => map.get(p)).filter((x): x is StartMenuApp => Boolean(x));
    const filtered = q ? list.filter((a) => a.name.toLowerCase().includes(q)) : list;
    return showAllPinned ? filtered : filtered.slice(0, 16);
  }, [apps, pinnedPaths, q, showAllPinned]);

  const filteredApps = useMemo(() => {
    if (!q) return apps;
    return apps.filter((a) => a.name.toLowerCase().includes(q));
  }, [apps, q]);

  const groupedApps = useMemo(() => {
    const groups = new Map<string, StartMenuApp[]>();
    for (const app of filteredApps) {
      const first = app.name.trim().charAt(0).toUpperCase();
      const letter = /^[A-Z]$/.test(first) ? first : "#";
      const arr = groups.get(letter) ?? [];
      arr.push(app);
      groups.set(letter, arr);
    }
    return Array.from(groups.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [filteredApps]);

  const recentItems = useMemo(() => {
    const base =
      railTab === "pictures"
        ? profile.recent.filter((r) => r.kind === "media")
        : railTab === "documents"
          ? profile.recent.filter((r) => r.kind !== "media")
          : profile.recent;
    const filtered = q ? base.filter((r) => r.name.toLowerCase().includes(q)) : base;
    return showAllRecent || railTab !== "home" ? filtered : filtered.slice(0, 6);
  }, [profile.recent, railTab, q, showAllRecent]);

  const userInitial = (profile.username.trim().charAt(0) || "U").toUpperCase();
  const pinnedSet = useMemo(() => new Set(pinnedPaths ?? []), [pinnedPaths]);

  // Fetch real Windows icons in prioritized lightweight batches (pinned & recent first, then A-Z)
  useEffect(() => {
    let cancelled = false;
    const ordered: string[] = [];
    const seen = new Set<string>();
    const push = (p: string) => {
      if (!p || seen.has(p) || ICON_MAP_CACHE.has(p) || ICON_INFLIGHT.has(p)) return;
      seen.add(p);
      ordered.push(p);
    };
    for (const a of pinnedApps) push(a.path);
    for (const r of recentItems) push(r.path);
    for (const a of apps) push(a.path);
    for (const r of profile.recent) push(r.path);
    if (ordered.length === 0) return;

    const BATCH = 24;
    let idx = 0;
    let timer: number | undefined;

    const runNext = () => {
      if (cancelled || idx >= ordered.length) return;
      const slice = ordered.slice(idx, idx + BATCH);
      idx += BATCH;
      for (const p of slice) ICON_INFLIGHT.add(p);
      void getPathIcons(slice).then((res) => {
        for (const p of slice) {
          ICON_INFLIGHT.delete(p);
          ICON_MAP_CACHE.set(p, res[p] ?? null);
        }
        if (!cancelled) {
          setIcons((prev) => ({ ...prev, ...res }));
          if (idx < ordered.length) {
            timer = window.setTimeout(runNext, 25);
          }
        }
      });
    };

    runNext();
    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [apps, pinnedApps, recentItems, profile.recent]);

  return (
    <div
      className={`sm-root${isDark ? " is-dark" : " is-light"}${prefs.reduceMotion ? " is-reduced-motion" : ""}`}
      style={
        {
          "--sm-accent": prefs.accent || (isDark ? "#60a5fa" : "#18181b"),
          "--sm-glass-alpha": String(Math.max(0.76, Math.min(1, prefs.opacity ?? 0.96))),
        } as React.CSSProperties
      }
      onClick={() => {
        if (ctxMenu) setCtxMenu(null);
        if (powerOpen) setPowerOpen(false);
      }}
    >
      {/* Left Vertical Rail */}
      <aside className="sm-rail" aria-label="Navigation">
        <div className="sm-rail__group">
          <button
            type="button"
            className={`sm-rail__btn${railTab === "home" ? " is-active" : ""}`}
            title={t.startMenuHome}
            aria-label={t.startMenuHome}
            onClick={() => setRailTab("home")}
          >
            <Home size={19} strokeWidth={2} />
          </button>
          <button
            type="button"
            className={`sm-rail__btn${railTab === "documents" ? " is-active" : ""}`}
            title={t.startMenuDocuments}
            aria-label={t.startMenuDocuments}
            onClick={() => setRailTab("documents")}
          >
            <FileText size={19} strokeWidth={1.9} />
          </button>
          <button
            type="button"
            className={`sm-rail__btn${railTab === "pictures" ? " is-active" : ""}`}
            title={t.startMenuPictures}
            aria-label={t.startMenuPictures}
            onClick={() => setRailTab("pictures")}
          >
            <ImageIcon size={19} strokeWidth={1.9} />
          </button>
        </div>

        <div className="sm-rail__group sm-rail__group--bottom">
          <button
            type="button"
            className="sm-rail__btn"
            title={t.settingsTitle}
            aria-label={t.settingsTitle}
            onClick={() => {
              hideStartMenuWindow();
              openSettingsWindow();
            }}
          >
            <Settings size={19} strokeWidth={1.9} />
          </button>
          <button
            type="button"
            className={`sm-rail__btn${powerOpen ? " is-active" : ""}`}
            title="Power"
            aria-label="Power"
            onClick={(e) => {
              e.stopPropagation();
              setPowerOpen((v) => !v);
            }}
          >
            <Power size={19} strokeWidth={1.9} />
          </button>
        </div>

        {powerOpen && (
          <div className="sm-power-menu" onClick={(e) => e.stopPropagation()}>
            <button type="button" onClick={() => { hideStartMenuWindow(); triggerPowerAction("lock"); }}>
              <Lock size={14} /> <span>{t.startMenuPowerLock}</span>
            </button>
            <button type="button" onClick={() => { hideStartMenuWindow(); triggerPowerAction("sleep"); }}>
              <Moon size={14} /> <span>{t.startMenuPowerSleep}</span>
            </button>
            <button type="button" onClick={() => { hideStartMenuWindow(); triggerPowerAction("restart"); }}>
              <RotateCw size={14} /> <span>{t.startMenuPowerRestart}</span>
            </button>
            <button type="button" className="is-danger" onClick={() => { hideStartMenuWindow(); triggerPowerAction("shutdown"); }}>
              <Power size={14} /> <span>{t.startMenuPowerShutdown}</span>
            </button>
            <div className="sm-power-sep" />
            <button type="button" onClick={() => { hideStartMenuWindow(); quitPavilion(); }}>
              <LogOut size={14} /> <span>{t.startMenuPowerQuit}</span>
            </button>
          </div>
        )}
      </aside>

      {/* Main Content */}
      <div className="sm-main">
        {/* Top Search & Profile Bar */}
        <header className="sm-header">
          <div className="sm-search">
            <Search size={17} strokeWidth={2} className="sm-search__icon" />
            <input
              ref={searchRef}
              type="text"
              className="sm-search__input"
              placeholder={t.startMenuSearch}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && filteredApps.length > 0) {
                  handleLaunch(filteredApps[0].path);
                }
              }}
            />
          </div>

          <button
            type="button"
            className="sm-profile"
            title={profile.username}
            onClick={() => {
              hideStartMenuWindow();
              openUserFolder("home");
            }}
          >
            <span className="sm-profile__avatar">{userInitial}</span>
            <span className="sm-profile__name">{profile.username}</span>
          </button>
        </header>

        {/* Two-Column Body */}
        <div className="sm-body">
          {/* Left Column */}
          <section className="sm-left">
            {railTab === "home" ? (
              <>
                <div className="sm-section-head">
                  <h2 className="sm-section-title">{t.startMenuPinned}</h2>
                  <button
                    type="button"
                    className="sm-section-action"
                    onClick={() => setShowAllPinned((v) => !v)}
                  >
                    {showAllPinned ? t.startMenuShowLess : t.startMenuShowAll}
                  </button>
                </div>

                {pinnedApps.length === 0 ? (
                  <div className="sm-empty">{t.startMenuNoMatches}</div>
                ) : (
                  <div className="sm-pinned-grid">
                    {pinnedApps.map((app) => {
                      return (
                        <button
                          key={app.path}
                          type="button"
                          className="sm-app-tile"
                          title={app.name}
                          onClick={() => handleLaunch(app.path)}
                          onContextMenu={(e) => handleContext(e, app)}
                        >
                          {renderTileIcon(app.name, app.path, "", isDark, icons)}
                          <span className="sm-tile-label">{app.name}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="sm-section-head sm-section-head--recent">
                  <h2 className="sm-section-title">{t.startMenuRecent}</h2>
                  <button
                    type="button"
                    className="sm-section-action"
                    onClick={() => setShowAllRecent((v) => !v)}
                  >
                    {showAllRecent ? t.startMenuShowLess : t.startMenuShowAll}
                  </button>
                </div>

                {recentItems.length === 0 ? (
                  <div className="sm-empty">{t.startMenuNoRecent}</div>
                ) : (
                  <div className="sm-recent-grid">
                    {recentItems.map((item) => {
                      return (
                        <button
                          key={item.path}
                          type="button"
                          className="sm-recent-item"
                          title={item.name}
                          onClick={() => handleLaunch(item.path)}
                        >
                          {renderTileIcon(item.name, item.path, "sm-tile-icon--sm", isDark, icons)}
                          <span className="sm-recent-meta">
                            <span className="sm-recent-name">{item.name}</span>
                            <span className="sm-recent-sub">
                              {formatRelative(item.modifiedSecs, t.startMenuRecentlyAdded)}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="sm-section-head">
                  <h2 className="sm-section-title">
                    {railTab === "documents" ? t.startMenuDocuments : t.startMenuPictures}
                  </h2>
                  <button
                    type="button"
                    className="sm-folder-btn"
                    onClick={() => {
                      hideStartMenuWindow();
                      openUserFolder(railTab);
                    }}
                  >
                    <FolderOpen size={14} />
                    <span>{t.startMenuOpenFolder}</span>
                  </button>
                </div>

                {recentItems.length === 0 ? (
                  <div className="sm-empty">{t.startMenuNoRecent}</div>
                ) : (
                  <div className="sm-recent-grid sm-recent-grid--two">
                    {recentItems.map((item) => {
                      return (
                        <button
                          key={item.path}
                          type="button"
                          className="sm-recent-item"
                          title={item.name}
                          onClick={() => handleLaunch(item.path)}
                        >
                          {renderTileIcon(item.name, item.path, "sm-tile-icon--sm", isDark, icons)}
                          <span className="sm-recent-meta">
                            <span className="sm-recent-name">{item.name}</span>
                            <span className="sm-recent-sub">
                              {formatRelative(item.modifiedSecs, t.startMenuRecentlyAdded)}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </section>

          {/* Right Column: All apps A-Z Card */}
          <aside className="sm-allapps-card" aria-label={t.startMenuAllApps}>
            <div className="sm-allapps-head">
              <span className="sm-section-title sm-section-title--sm">{t.startMenuAllApps}</span>
              <span className="sm-allapps-az">A–Z</span>
            </div>

            <div className="sm-allapps-scroll">
              {groupedApps.length === 0 ? (
                <div className="sm-empty">{t.startMenuNoMatches}</div>
              ) : (
                groupedApps.map(([letter, list]) => (
                  <div key={letter} className="sm-az-group">
                    <div className="sm-az-letter">{letter}</div>
                    {list.map((app) => {
                      return (
                        <button
                          key={app.path}
                          type="button"
                          className="sm-az-item"
                          title={app.name}
                          onClick={() => handleLaunch(app.path)}
                          onContextMenu={(e) => handleContext(e, app)}
                        >
                          {renderTileIcon(app.name, app.path, "sm-tile-icon--xs", isDark, icons)}
                          <span className="sm-az-name">{app.name}</span>
                        </button>
                      );
                    })}
                  </div>
                ))
              )}
            </div>
          </aside>
        </div>
      </div>

      {/* Right-Click Pin/Unpin Context Menu */}
      {ctxMenu && (
        <div
          className="sm-ctx"
          style={{ left: ctxMenu.x, top: ctxMenu.y }}
          onClick={(e) => e.stopPropagation()}
        >
          <button type="button" onClick={() => togglePin(ctxMenu.app)}>
            {pinnedSet.has(ctxMenu.app.path) ? t.startMenuUnpin : t.startMenuPin}
          </button>
        </div>
      )}
    </div>
  );
}
