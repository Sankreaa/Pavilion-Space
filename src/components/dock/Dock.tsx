import { getTranslations } from "../../i18n/translations";
import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import {
  BrowserIcon,
  CalendarIcon,
  ChatIcon,
  FolderIcon,
  GamesIcon,
  NotesIcon,
  PavilionIcon,
  SettingsIcon,
  StoreIcon,
  TasksIcon,
  TerminalIcon,
  TrashIcon,
} from "./DockIcons";
import {
  activateTaskbarItem,
  closeWindow,
  launchDockApp,
  setDockMenuOpen,
  useDockVisible,
  usePavilionPrefs,
  useRunningDockApps,
  useTaskbarItems,
  type TaskbarItem,
} from "../../hooks/useSystem";

interface StaticDockApp {
  id: string;
  label: string;
  icon: ReactNode;
}

type ItemAnimKind = "bounce" | "minimize" | "restore";

interface ActiveAnim {
  id: string;
  kind: ItemAnimKind;
}

interface ContextMenuState {
  item: TaskbarItem;
  iconX: number;
  iconY: number;
}

const PREVIEW_DOCK_APPS: StaticDockApp[] = [
  { id: "browser", label: "Browser", icon: <BrowserIcon /> },
  { id: "calendar", label: "Calendar", icon: <CalendarIcon /> },
  { id: "files", label: "Files", icon: <FolderIcon /> },
  { id: "store", label: "Store", icon: <StoreIcon /> },
  { id: "notes", label: "Notes", icon: <NotesIcon /> },
  { id: "tasks", label: "Tasks", icon: <TasksIcon /> },
  { id: "terminal", label: "Terminal", icon: <TerminalIcon /> },
  { id: "settings", label: "Settings", icon: <SettingsIcon /> },
  { id: "chat", label: "Chat", icon: <ChatIcon /> },
  { id: "games", label: "Games", icon: <GamesIcon /> },
  { id: "desktop", label: "Show Desktop", icon: <PavilionIcon /> },
  { id: "trash", label: "Recycle Bin", icon: <TrashIcon /> },
];

function animClassFor(anim: ActiveAnim | null, id: string): string {
  if (!anim || anim.id !== id) return "";
  if (anim.kind === "minimize") return " is-minimizing";
  if (anim.kind === "restore") return " is-restoring";
  return " is-bouncing";
}

export function Dock() {
  const [anim, setAnim] = useState<ActiveAnim | null>(null);
  const [ctxMenu, setCtxMenu] = useState<ContextMenuState | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const timer = useRef<number | null>(null);
  const visible = useDockVisible();
  const [prefs] = usePavilionPrefs();
  const t = getTranslations(prefs.language);
  const iconPx = prefs.dockSize === "compact" ? 30 : prefs.dockSize === "large" ? 40 : 34;
  const taskbarItems = useTaskbarItems();
  const runningStatic = useRunningDockApps();

  useEffect(() => {
    setDockMenuOpen(ctxMenu !== null);
  }, [ctxMenu]);

  useEffect(() => {
    if (!ctxMenu) return;
    const close = () => setCtxMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("click", close);
    window.addEventListener("blur", close);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("blur", close);
      window.removeEventListener("keydown", onKey);
    };
  }, [ctxMenu]);

  const triggerAnim = (id: string, kind: ItemAnimKind) => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    setAnim({ id, kind });
    timer.current = window.setTimeout(() => setAnim(null), 380);
  };

  const getIconScreenCenter = (el: HTMLElement) => {
    const rect = el.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    return {
      iconX: Math.round((window.screenX + rect.left + rect.width / 2) * dpr),
      iconY: Math.round((window.screenY + rect.top + rect.height / 2) * dpr),
    };
  };

  const handleTaskbarClick = async (
    event: MouseEvent<HTMLButtonElement>,
    item: TaskbarItem,
  ) => {
    setCtxMenu(null);
    const { iconX, iconY } = getIconScreenCenter(event.currentTarget);
    const action = await activateTaskbarItem(item.target, item.hwnd, iconX, iconY);
    if (action === "minimized") triggerAnim(item.id, "minimize");
    else if (action === "restored") triggerAnim(item.id, "restore");
    else triggerAnim(item.id, "bounce");
  };

  const handleContextMenu = (
    event: MouseEvent<HTMLButtonElement>,
    item: TaskbarItem,
  ) => {
    event.preventDefault();
    event.stopPropagation();
    const { iconX, iconY } = getIconScreenCenter(event.currentTarget);
    setCtxMenu({ item, iconX, iconY });
  };

  const magStyleFor = (idx: number): CSSProperties | undefined => {
    if (!prefs.dockMagnification || prefs.reduceMotion || hoverIdx === null || ctxMenu !== null) return undefined;
    const dist = Math.abs(hoverIdx - idx);
    if (dist === 0) return { transform: "translateY(-8px) scale(1.32)" };
    if (dist === 1) return { transform: "translateY(-4px) scale(1.15)" };
    if (dist === 2) return { transform: "translateY(-1px) scale(1.05)" };
    return undefined;
  };

  const dockClass = `dock${visible ? "" : " is-hidden"}`;

  if (taskbarItems && taskbarItems.length > 0) {
    return (
      <div className="dock-container">
        {ctxMenu && (
          <div
            className="dock-context"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="dock-context__title">{ctxMenu.item.label}</span>
            {ctxMenu.item.running && ctxMenu.item.hwnd !== null && (
              <>
                <button
                  type="button"
                  className="dock-context__btn"
                  onClick={() => {
                    const { item, iconX, iconY } = ctxMenu;
                    setCtxMenu(null);
                    void activateTaskbarItem(item.target, item.hwnd, iconX, iconY);
                  }}
                >
                  {ctxMenu.item.minimized ? t.dockRestore : t.dockMinimize}
                </button>
                <button
                  type="button"
                  className="dock-context__btn is-danger"
                  onClick={() => {
                    const hwnd = ctxMenu.item.hwnd;
                    setCtxMenu(null);
                    if (hwnd !== null) closeWindow(hwnd);
                  }}
                >
                  {t.dockClose}
                </button>
              </>
            )}
            <button
              type="button"
              className="dock-context__btn"
              onClick={() => {
                const target = ctxMenu.item.target;
                setCtxMenu(null);
                void activateTaskbarItem(target, null);
              }}
            >
              {t.dockOpenNew}
            </button>
          </div>
        )}

        <nav className={dockClass} aria-label="Dock" aria-hidden={!visible} onMouseLeave={() => setHoverIdx(null)}>
          {taskbarItems.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              className={`dock__item${animClassFor(anim, item.id)}`}
              aria-label={item.label}
              title=""
              onClick={(e) => {
                void handleTaskbarClick(e, item);
              }}
              onMouseEnter={() => setHoverIdx(idx)}
              onContextMenu={(e) => handleContextMenu(e, item)}
            >
              <span
                className="dock__icon"
                style={{ display: "grid", placeItems: "center", ...magStyleFor(idx) }}
              >
                {item.iconDataUrl ? (
                  <img
                    src={item.iconDataUrl}
                    alt=""
                    draggable={false}
                    style={{
                      width: iconPx,
                      height: iconPx,
                      objectFit: "contain",
                      borderRadius: 8,
                      display: "block",
                    }}
                  />
                ) : (
                  <PavilionIcon />
                )}
              </span>
              {!ctxMenu && (
                <span className="dock__tooltip" role="tooltip">
                  {item.minimized ? `${item.label} (${t.dockMinimizedTag})` : item.label}
                </span>
              )}
              {item.running && (
                <span
                  className={`dock__running${item.minimized ? " is-minimized" : ""}`}
                  aria-hidden="true"
                />
              )}
            </button>
          ))}

          <span
            aria-hidden="true"
            style={{
              width: 1,
              height: 26,
              margin: "0 3px",
              background: "rgba(255, 255, 255, 0.16)",
              borderRadius: 1,
              flexShrink: 0,
            }}
          />

          <button
            type="button"
            className={`dock__item${animClassFor(anim, "trash")}`}
            aria-label={t.recycleBin}
            title=""
            onClick={() => {
              setCtxMenu(null);
              triggerAnim("trash", "bounce");
              launchDockApp("trash");
            }}
          >
            <span className="dock__icon">
              <TrashIcon />
            </span>
            {!ctxMenu && (
              <span className="dock__tooltip" role="tooltip">
                Recycle Bin
              </span>
            )}
          </button>
        </nav>
      </div>
    );
  }

  return (
    <nav className={dockClass} aria-label="Dock" aria-hidden={!visible} onMouseLeave={() => setHoverIdx(null)}>
      {PREVIEW_DOCK_APPS.map((app) => (
        <button
          key={app.id}
          type="button"
          className={`dock__item${animClassFor(anim, app.id)}`}
          aria-label={app.label}
          title=""
          onClick={() => {
            triggerAnim(app.id, "bounce");
            launchDockApp(app.id);
          }}
        >
          <span className="dock__icon">{app.icon}</span>
          <span className="dock__tooltip" role="tooltip">
            {app.label}
          </span>
          {runningStatic.has(app.id) && <span className="dock__running" aria-hidden="true" />}
        </button>
      ))}
    </nav>
  );
}
