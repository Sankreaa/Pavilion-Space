import { useRef, useState, type MouseEvent, type ReactNode } from "react";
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
  launchDockApp,
  useDockVisible,
  useRunningDockApps,
  useTaskbarItems,
} from "../hooks/useSystem";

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
  const timer = useRef<number | null>(null);
  const visible = useDockVisible();
  const taskbarItems = useTaskbarItems();
  const runningStatic = useRunningDockApps();

  const triggerAnim = (id: string, kind: ItemAnimKind) => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    setAnim({ id, kind });
    timer.current = window.setTimeout(() => setAnim(null), 380);
  };

  const handleTaskbarClick = async (
    event: MouseEvent<HTMLButtonElement>,
    id: string,
    target: string,
    hwnd: number | null,
  ) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const iconX = Math.round((window.screenX + rect.left + rect.width / 2) * dpr);
    const iconY = Math.round((window.screenY + rect.top + rect.height / 2) * dpr);

    const action = await activateTaskbarItem(target, hwnd, iconX, iconY);
    if (action === "minimized") {
      triggerAnim(id, "minimize");
    } else if (action === "restored") {
      triggerAnim(id, "restore");
    } else {
      triggerAnim(id, "bounce");
    }
  };

  const dockClass = `dock${visible ? "" : " is-hidden"}`;

  if (taskbarItems && taskbarItems.length > 0) {
    return (
      <nav className={dockClass} aria-label="Dock" aria-hidden={!visible}>
        {taskbarItems.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`dock__item${animClassFor(anim, item.id)}`}
            aria-label={item.label}
            title=""
            onClick={(e) => {
              void handleTaskbarClick(e, item.id, item.target, item.hwnd);
            }}
          >
            <span
              className="dock__icon"
              style={{ display: "grid", placeItems: "center" }}
            >
              {item.iconDataUrl ? (
                <img
                  src={item.iconDataUrl}
                  alt=""
                  draggable={false}
                  style={{
                    width: 34,
                    height: 34,
                    objectFit: "contain",
                    borderRadius: 8,
                    display: "block",
                  }}
                />
              ) : (
                <PavilionIcon />
              )}
            </span>
            <span className="dock__tooltip" role="tooltip">
              {item.minimized ? `${item.label} (Minimized)` : item.label}
            </span>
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
          aria-label="Recycle Bin"
          title=""
          onClick={() => {
            triggerAnim("trash", "bounce");
            launchDockApp("trash");
          }}
        >
          <span className="dock__icon">
            <TrashIcon />
          </span>
          <span className="dock__tooltip" role="tooltip">
            Recycle Bin
          </span>
        </button>
      </nav>
    );
  }

  return (
    <nav className={dockClass} aria-label="Dock" aria-hidden={!visible}>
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
