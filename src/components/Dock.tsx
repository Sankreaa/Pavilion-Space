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
import { launchDockApp, useRunningDockApps } from "../hooks/useSystem";

interface DockApp {
  id: string;
  label: string;
  icon: ReactNode;
}

/** Order matches the reference dock. */
const DOCK_APPS: DockApp[] = [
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
  { id: "trash", label: "Trash", icon: <TrashIcon /> },
];

export function Dock() {
  const [bouncing, setBouncing] = useState<string | null>(null);
  const timer = useRef<number | null>(null);
  const running = useRunningDockApps();

  const handleClick = (id: string) => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    setBouncing(id);
    timer.current = window.setTimeout(() => setBouncing(null), 340);
    launchDockApp(id);
  };

  return (
    <nav className="dock" aria-label="Dock">
      {DOCK_APPS.map((app) => (
        <button
          key={app.id}
          type="button"
          className={`dock__item${bouncing === app.id ? " is-bouncing" : ""}`}
          aria-label={app.label}
          title=""
          onClick={() => handleClick(app.id)}
        >
          <span className="dock__icon">{app.icon}</span>
          <span className="dock__tooltip" role="tooltip">
            {app.label}
          </span>
          {running.has(app.id) && <span className="dock__running" aria-hidden="true" />}
        </button>
      ))}
    </nav>
  );
}
