import type { ReactNode } from "react";

const FONT = "Inter Variable, Inter, Segoe UI, sans-serif";

function Tile({ id, from, to, children }: { id: string; from: string; to: string; children: ReactNode }) {
  return (
    <svg viewBox="0 0 40 40" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={from} />
          <stop offset="1" stopColor={to} />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="10" fill={`url(#${id})`} />
      {children}
      <rect
        x="1"
        y="1"
        width="38"
        height="19"
        rx="9"
        fill="#ffffff"
        opacity="0.07"
        pointerEvents="none"
      />
    </svg>
  );
}

export function BrowserIcon() {
  return (
    <Tile id="tile-browser" from="#ffb347" to="#ff7a1f">
      <circle cx="20" cy="20" r="10.5" fill="none" stroke="#fff" strokeWidth="2.2" />
      <ellipse cx="20" cy="20" rx="4.4" ry="10.5" fill="none" stroke="#fff" strokeWidth="2" />
      <path
        d="M9.5 20h21M11.6 14.6h16.8M11.6 25.4h16.8"
        fill="none"
        stroke="#fff"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </Tile>
  );
}

export function CalendarIcon() {
  return (
    <svg viewBox="0 0 40 40" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="40" height="40" rx="10" fill="#fbfbfc" />
      <text
        x="20"
        y="12.6"
        textAnchor="middle"
        fontFamily={FONT}
        fontSize="5.6"
        fontWeight="700"
        letterSpacing="0.4"
        fill="#e5484d"
      >
        DEC
      </text>
      <text
        x="20"
        y="30.4"
        textAnchor="middle"
        fontFamily={FONT}
        fontSize="17"
        fontWeight="700"
        letterSpacing="-0.4"
        fill="#1c1c1e"
      >
        17
      </text>
    </svg>
  );
}

export function FolderIcon() {
  return (
    <Tile id="tile-folder" from="#4fb8ff" to="#1a7cf0">
      <path
        d="M9.5 15a2.2 2.2 0 0 1 2.2-2.2h4.9l2.3 2.5h9.4a2.2 2.2 0 0 1 2.2 2.2v8.8a2.2 2.2 0 0 1-2.2 2.2H11.7a2.2 2.2 0 0 1-2.2-2.2z"
        fill="#fff"
      />
      <path
        d="M9.5 17.6h21"
        stroke="#1a7cf0"
        strokeOpacity="0.18"
        strokeWidth="1.2"
      />
    </Tile>
  );
}

export function StoreIcon() {
  return (
    <Tile id="tile-store" from="#43b6ff" to="#1e78ef">
      <path
        d="M11.5 15.5h17l1.1 12.1a2 2 0 0 1-2 2.2H12.4a2 2 0 0 1-2-2.2z"
        fill="#fff"
      />
      <path
        d="M15.5 16v-2.1a4.5 4.5 0 0 1 9 0V16"
        fill="none"
        stroke="#fff"
        strokeWidth="2.3"
        strokeLinecap="round"
      />
      <path d="M14.6 20.4h10.8" stroke="#1e78ef" strokeWidth="1.8" strokeLinecap="round" opacity="0.35" />
    </Tile>
  );
}

export function NotesIcon() {
  return (
    <svg viewBox="0 0 40 40" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="40" height="40" rx="10" fill="#fbfbfc" />
      <g transform="rotate(38 20 20)">
        <rect x="18" y="8" width="4" height="17.5" rx="1.4" fill="#2f3542" />
        <rect x="18" y="8" width="4" height="4.2" rx="1.4" fill="#e5484d" />
        <path d="M18 25.5h4L20 30.6z" fill="#f2b544" />
        <path d="M19.4 28.2h1.2L20 30.6z" fill="#2f3542" />
      </g>
    </svg>
  );
}

export function TasksIcon() {
  return (
    <svg viewBox="0 0 40 40" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="40" height="40" rx="10" fill="#fbfbfc" />
      {[
        { y: 14, dot: "#3b82f6", w: 12 },
        { y: 20.2, dot: "#f59e0b", w: 9.5 },
        { y: 26.4, dot: "#22c55e", w: 11 },
      ].map((row) => (
        <g key={row.y}>
          <circle cx="12.4" cy={row.y} r="1.9" fill={row.dot} />
          <rect x="17" y={row.y - 1.25} width={row.w} height="2.5" rx="1.25" fill="#31384a" />
        </g>
      ))}
    </svg>
  );
}

export function TerminalIcon() {
  return (
    <Tile id="tile-terminal" from="#242a4f" to="#0f1220">
      <path
        d="M11.5 14.5l5 5.5-5 5.5"
        fill="none"
        stroke="#54e08b"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M20 25.5h8.5" stroke="#54e08b" strokeWidth="2.6" strokeLinecap="round" />
    </Tile>
  );
}

export function SettingsIcon() {
  return (
    <Tile id="tile-settings" from="#9aa1ad" to="#5d6470">
      <circle cx="20" cy="20" r="5.4" fill="none" stroke="#fff" strokeWidth="3" />
      <path
        d="M20 10v2.2M20 27.8V30M10 20h2.2M27.8 20H30M12.9 12.9l1.6 1.6M25.5 25.5l1.6 1.6M27.1 12.9l-1.6 1.6M14.5 25.5l-1.6 1.6"
        stroke="#fff"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <circle cx="20" cy="20" r="2.1" fill="#6d7480" />
    </Tile>
  );
}

export function ChatIcon() {
  return (
    <Tile id="tile-chat" from="#9b6dff" to="#6f46f5">
      <rect x="10" y="10.5" width="20" height="14" rx="4" fill="#fff" />
      <path d="M15.2 24.2h5L15.2 29z" fill="#fff" />
      <circle cx="15.4" cy="17.5" r="1.35" fill="#7b4ff6" />
      <circle cx="20" cy="17.5" r="1.35" fill="#7b4ff6" />
      <circle cx="24.6" cy="17.5" r="1.35" fill="#7b4ff6" />
    </Tile>
  );
}

export function GamesIcon() {
  return (
    <Tile id="tile-games" from="#3c4469" to="#1a1e32">
      <rect x="7.5" y="13.5" width="25" height="14" rx="7" fill="#eef2ff" />
      <path
        d="M13 17.5v6M10 20.5h6"
        stroke="#1a1e32"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <circle cx="25.6" cy="18.4" r="1.5" fill="#5b8cff" />
      <circle cx="28.2" cy="22" r="1.5" fill="#ff6b8b" />
    </Tile>
  );
}

export function PavilionIcon() {
  return (
    <Tile id="tile-pavilion" from="#52a8ff" to="#1d5fe0">
      <rect x="8.5" y="10.5" width="23" height="19" rx="4" fill="none" stroke="#fff" strokeWidth="2.4" />
      <path d="M8.5 16h23" stroke="#fff" strokeWidth="2.2" />
      <circle cx="12.4" cy="13.3" r="0.95" fill="#fff" />
      <circle cx="15.4" cy="13.3" r="0.95" fill="#fff" />
      <rect x="12.8" y="19.8" width="6" height="5.6" rx="1.2" fill="#fff" />
      <path d="M22 20.3h5.2M22 23.9h4.2" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
    </Tile>
  );
}

export function TrashIcon() {
  return (
    <Tile id="tile-trash" from="#2b2f3d" to="#11131b">
      <path
        d="M13.8 15.5h12.4l-1 13.2a2 2 0 0 1-2 1.8h-6.4a2 2 0 0 1-2-1.8z"
        fill="#e9edf6"
      />
      <path d="M11.8 13.4h16.4" stroke="#e9edf6" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M17 11.3h6" stroke="#e9edf6" strokeWidth="2.2" strokeLinecap="round" />
      <path
        d="M17.6 18.6v8.1M22.4 18.6v8.1"
        stroke="#14161f"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </Tile>
  );
}
