import { useRef, useState, type ReactNode } from "react";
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

export function Dock() {
  const [bouncing, setBouncing] = useState<string | null>(null);
  const timer = useRef<number | null>(null);
  const visible = useDockVisible();
  const taskbarItems = useTaskbarItems();
  const runningStatic = useRunningDockApps();

  const triggerBounce = (id: string) => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    setBouncing(id);
    timer.current = window.setTimeout(() => setBouncing(null), 340);
  };

  const dockClass = `dock${visible ? "" : " is-hidden"}`;

  if (taskbarItems && taskbarItems.length > 0) {
    return (
      <nav className={dockClass} aria-label="Dock" aria-hidden={!visible}>
        {taskbarItems.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`dock__item${bouncing === item.id ? " is-bouncing" : ""}`}
            aria-label={item.label}
            title=""
            onClick={() => {
              triggerBounce(item.id);
              activateTaskbarItem(item.target, item.hwnd);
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
              {item.label}
            </span>
            {item.running && <span className="dock__running" aria-hidden="true" />}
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
          className={`dock__item${bouncing === "trash" ? " is-bouncing" : ""}`}
          aria-label="Recycle Bin"
          title=""
          onClick={() => {
            triggerBounce("trash");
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
          className={`dock__item${bouncing === app.id ? " is-bouncing" : ""}`}
          aria-label={app.label}
          title=""
          onClick={() => {
            triggerBounce(app.id);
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
