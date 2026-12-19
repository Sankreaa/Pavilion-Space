import type { MoodboardStrings } from "../../i18n/moodboardI18n";

export type FreeItemKind = "sticky" | "text" | "image" | "link" | "rect" | "circle" | "frame" | "kanban" | "swatch";
export type ToolMode = "select" | "arrow" | "pen";
export type ViewMode = "home" | "space" | "board";
export type TemplateKind = "blank" | "kanban" | "flowchart" | "personas";

export interface KanbanCard {
  id: string;
  title: string;
  tag: string;
  tagColor: string;
}

export interface KanbanColumn {
  id: string;
  title: string;
  accent: string;
  cards: KanbanCard[];
}

export interface FreeItem {
  id: string;
  kind: FreeItemKind;
  x: number;
  y: number;
  w: number;
  h: number;
  z: number;
  content: string;
  color?: string;
  linkUrl?: string;
  linkTitle?: string;
  linkSite?: string;
  linkImage?: string | null;
  linkFavicon?: string | null;
  isYoutube?: boolean;
  loading?: boolean;
  kanbanCols?: KanbanColumn[];
  swatchColors?: string[];
  locked?: boolean;
  fontSize?: "sm" | "md" | "lg";
  fontWeight?: "normal" | "bold";
}

export interface Connector {
  id: string;
  fromId: string;
  toId: string;
  color: string;
}

export interface Stroke {
  id: string;
  color: string;
  width: number;
  points: { x: number; y: number }[];
}

export interface SpaceData {
  id: string;
  name: string;
  description: string;
  color: string;
}

export interface BoardData {
  id: string;
  spaceId: string;
  name: string;
  starred?: boolean;
  updatedAt: number;
  freeItems: FreeItem[];
  connectors: Connector[];
  strokes: Stroke[];
}

export interface CustomTemplate {
  id: string;
  name: string;
  createdAt: number;
  freeItems: FreeItem[];
  connectors: Connector[];
  strokes: Stroke[];
}

export interface StoreState {
  activeId: string;
  spaces: SpaceData[];
  boards: BoardData[];
  customTemplates?: CustomTemplate[];
}

export const LOCAL_FALLBACK_KEY = "pavilion.moodboards.v2";
export const GRID_STEP = 24;
export const STICKY_COLORS = ["#fef08a", "#fbcfe8", "#bae6fd", "#bbf7d0", "#e9d5ff"];
export const SHAPE_COLORS = ["#ffffff", "#fef08a", "#fbcfe8", "#bae6fd", "#bbf7d0", "#334155"];
export const PEN_COLORS = ["#2563eb", "#ef4444", "#10b981", "#f59e0b", "#1e293b", "#f8fafc"];
export const TAG_PRESETS = [
  { label: "UI", color: "#3b82f6" },
  { label: "High", color: "#ef4444" },
  { label: "Idea", color: "#f59e0b" },
  { label: "Ref", color: "#10b981" },
  { label: "Note", color: "#8b5cf6" },
];
export const SPACE_COLORS = ["#2563eb", "#10b981", "#f59e0b", "#ec4899", "#8b5cf6"];

export function uid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function defaultSize(kind: FreeItemKind): { w: number; h: number } {
  switch (kind) {
    case "sticky": return { w: 192, h: 168 };
    case "text": return { w: 220, h: 64 };
    case "image": return { w: 264, h: 192 };
    case "link": return { w: 288, h: 264 };
    case "rect": return { w: 192, h: 144 };
    case "circle": return { w: 168, h: 168 };
    case "frame": return { w: 432, h: 312 };
    case "kanban": return { w: 744, h: 384 };
    case "swatch": return { w: 312, h: 156 };
  }
}

export function defaultKanbanColumns(s: MoodboardStrings): KanbanColumn[] {
  return [
    {
      id: uid("kcol"),
      title: s.kanbanBacklog,
      accent: "#64748b",
      cards: [{ id: uid("kcard"), title: "Collect references", tag: "Ref", tagColor: "#10b981" }],
    },
    {
      id: uid("kcol"),
      title: s.kanbanInProgress,
      accent: "#f59e0b",
      cards: [{ id: uid("kcard"), title: "Explore layout & colors", tag: "UI", tagColor: "#3b82f6" }],
    },
    {
      id: uid("kcol"),
      title: s.kanbanDone,
      accent: "#10b981",
      cards: [],
    },
  ];
}

export function createEmptyBoard(s: MoodboardStrings, spaceId: string, name?: string): BoardData {
  return {
    id: uid("board"),
    spaceId,
    name: name ?? s.defaultProject,
    starred: false,
    updatedAt: Date.now(),
    freeItems: [],
    connectors: [],
    strokes: [],
  };
}

export function createTemplateBoard(kind: TemplateKind, s: MoodboardStrings, spaceId: string): BoardData {
  if (kind === "blank") return createEmptyBoard(s, spaceId, s.defaultProject);
  if (kind === "kanban") {
    const b = createEmptyBoard(s, spaceId, s.tplKanban);
    b.freeItems.push({
      id: uid("kb"),
      kind: "kanban",
      x: 168,
      y: 120,
      w: 768,
      h: 408,
      z: 1,
      content: s.tplKanban,
      kanbanCols: defaultKanbanColumns(s),
    });
    return b;
  }
  if (kind === "flowchart") {
    const b = createEmptyBoard(s, spaceId, s.tplFlowchart);
    const n1 = uid("fi"), n2 = uid("fi"), n3 = uid("fi");
    b.freeItems.push(
      { id: n1, kind: "rect", x: 168, y: 216, w: 192, h: 96, z: 1, content: "", color: "#bae6fd" },
      { id: n2, kind: "rect", x: 432, y: 216, w: 192, h: 96, z: 2, content: "", color: "#fef08a" },
      { id: n3, kind: "rect", x: 696, y: 216, w: 192, h: 96, z: 3, content: "", color: "#bbf7d0" },
    );
    b.connectors.push(
      { id: uid("cn"), fromId: n1, toId: n2, color: "#3b82f6" },
      { id: uid("cn"), fromId: n2, toId: n3, color: "#3b82f6" },
    );
    return b;
  }
  const b = createEmptyBoard(s, spaceId, s.tplPersonas);
  const cols = ["#bae6fd", "#bbf7d0", "#fef08a"];
  const rows = ["#fef08a", "#fbcfe8", "#e9d5ff"];
  b.freeItems.push({ id: uid("fr"), kind: "frame", x: 144, y: 96, w: 696, h: 552, z: 0, content: s.tplPersonas });
  for (let c = 0; c < 3; c++) {
    b.freeItems.push({
      id: uid("st"), kind: "sticky", x: 168 + c * 216, y: 120, w: 192, h: 144, z: c + 1,
      content: `Group ${c + 1}`, color: cols[c],
    });
    for (let r = 0; r < 2; r++) {
      b.freeItems.push({
        id: uid("st"), kind: "sticky", x: 168 + c * 216, y: 288 + r * 168, w: 192, h: 144, z: 4 + c * 2 + r,
        content: s.newStickyText, color: rows[(c + r) % rows.length],
      });
    }
  }
  return b;
}

export function normalizeStore(raw: Partial<StoreState>, s: MoodboardStrings): StoreState {
  const spaces: SpaceData[] = Array.isArray(raw.spaces) && raw.spaces.length > 0
    ? raw.spaces
    : [{ id: "space_default", name: s.defaultSpace, description: "", color: SPACE_COLORS[0] }];
  const fallbackSpaceId = spaces[0].id;
  const rawBoards = Array.isArray(raw.boards) && raw.boards.length > 0
    ? raw.boards
    : [createEmptyBoard(s, fallbackSpaceId)];
  const boards: BoardData[] = rawBoards.map((b) => {
    const items = Array.isArray(b.freeItems)
      ? b.freeItems.map((it, idx) => {
          const def = defaultSize(it.kind ?? "sticky");
          return {
            ...it,
            w: typeof it.w === "number" && it.w > 24 ? it.w : def.w,
            h: typeof it.h === "number" && it.h > 24 ? it.h : def.h,
            z: typeof it.z === "number" ? it.z : idx + 1,
          } as FreeItem;
        })
      : [];
    return {
      id: b.id ?? uid("board"),
      spaceId: spaces.some((sp) => sp.id === b.spaceId) ? b.spaceId : fallbackSpaceId,
      name: b.name ?? s.defaultProject,
      starred: Boolean(b.starred),
      updatedAt: typeof b.updatedAt === "number" ? b.updatedAt : Date.now(),
      freeItems: items,
      connectors: Array.isArray(b.connectors) ? b.connectors : [],
      strokes: Array.isArray(b.strokes) ? b.strokes : [],
    };
  });
  const activeId = boards.some((b) => b.id === raw.activeId) ? (raw.activeId as string) : boards[0].id;
  return { activeId, spaces, boards };
}

export function formatRelativeTime(ts: number, justNow: string): string {
  const diff = Math.max(0, Date.now() - ts);
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return justNow;
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d`;
  return new Date(ts).toLocaleDateString();
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export function extractUrlFromText(text: string): string | null {
  const trimmed = text.trim();
  const match = trimmed.match(/^https?:\/\/\S+$/i);
  return match ? match[0] : null;
}

export function snapValue(v: number, enabled: boolean): number {
  return enabled ? Math.round(v / GRID_STEP) * GRID_STEP : v;
}

export function pointsToPath(pts: { x: number; y: number }[]): string {
  if (pts.length === 0) return "";
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y} L ${pts[0].x + 0.1} ${pts[0].y + 0.1}`;
  return pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
}

export function itemCenter(it: FreeItem): { x: number; y: number } {
  return { x: it.x + it.w / 2, y: it.y + it.h / 2 };
}

export function wrapCanvasText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth: number, lineHeight: number, maxLines = 4) {
  const words = text.split(/\s+/);
  let line = "";
  let cy = y;
  let count = 0;
  for (let i = 0; i < words.length; i++) {
    const test = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, cy);
      line = words[i];
      cy += lineHeight;
      count++;
      if (count >= maxLines - 1) break;
    } else {
      line = test;
    }
  }
  if (line && count < maxLines) ctx.fillText(line, x, cy);
}

export function loadImg(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function compressImageFile(
  file: File,
  maxDim = 1600,
  quality = 0.84
): Promise<{ dataUrl: string; w: number; h: number }> {
  const rawUrl = await fileToDataUrl(file);
  const img = await loadImg(rawUrl);
  if (!img || !img.naturalWidth || !img.naturalHeight) {
    return { dataUrl: rawUrl, w: 264, h: 192 };
  }
  const nw = img.naturalWidth;
  const nh = img.naturalHeight;
  const ratio = Math.min(1, maxDim / Math.max(nw, nh));
  const tw = Math.max(1, Math.round(nw * ratio));
  const th = Math.max(1, Math.round(nh * ratio));
  let dataUrl = rawUrl;
  try {
    const canvas = document.createElement("canvas");
    canvas.width = tw;
    canvas.height = th;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.drawImage(img, 0, 0, tw, th);
      const webp = canvas.toDataURL("image/webp", quality);
      if (webp.startsWith("data:image/webp") && webp.length < rawUrl.length) {
        dataUrl = webp;
      } else {
        const jpeg = canvas.toDataURL("image/jpeg", quality);
        if (jpeg.length < rawUrl.length) dataUrl = jpeg;
      }
    }
  } catch {}
  const maxSpawnW = 312;
  const scale = Math.min(1, maxSpawnW / Math.max(tw, th));
  const spawnW = Math.max(120, Math.round((tw * scale) / GRID_STEP) * GRID_STEP);
  const spawnH = Math.max(96, Math.round((th * scale) / GRID_STEP) * GRID_STEP);
  return { dataUrl, w: spawnW, h: spawnH };
}


export const DEFAULT_SWATCH_COLORS = ["#FF5A5F", "#FFB400", "#00A699", "#3B82F6", "#1F2937"];

export function extractYoutubeId(rawUrl?: string): string | null {
  if (!rawUrl) return null;
  try {
    const u = new URL(rawUrl);
    const host = u.hostname.replace(/^www\./, "").toLowerCase();
    if (host === "youtu.be") {
      const id = u.pathname.replace(/^\//, "").split("/")[0];
      return id && id.length >= 8 ? id : null;
    }
    if (host === "youtube.com" || host === "m.youtube.com" || host === "music.youtube.com") {
      const v = u.searchParams.get("v");
      if (v && v.length >= 8) return v;
      const m = u.pathname.match(/\/(?:embed|shorts|live)\/([A-Za-z0-9_-]{8,})/);
      if (m) return m[1];
    }
  } catch {
    return null;
  }
  return null;
}

export function createBoardFromCustomTemplate(tpl: CustomTemplate, spaceId: string): BoardData {
  const idMap = new Map<string, string>();
  const clonedItems = tpl.freeItems.map((it) => {
    const newId = uid("fi");
    idMap.set(it.id, newId);
    return {
      ...it,
      id: newId,
      swatchColors: it.swatchColors ? [...it.swatchColors] : undefined,
      kanbanCols: it.kanbanCols
        ? it.kanbanCols.map((c) => ({
            ...c,
            id: uid("kcol"),
            cards: c.cards.map((cd) => ({ ...cd, id: uid("kcard") })),
          }))
        : undefined,
    };
  });
  const clonedConns = tpl.connectors
    .map((cn) => {
      const fromId = idMap.get(cn.fromId);
      const toId = idMap.get(cn.toId);
      if (!fromId || !toId) return null;
      return { ...cn, id: uid("cn"), fromId, toId };
    })
    .filter((x): x is Connector => x !== null);
  const clonedStrokes = tpl.strokes.map((st) => ({
    ...st,
    id: uid("st"),
    points: st.points.map((p) => ({ ...p })),
  }));
  return {
    id: uid("board"),
    spaceId,
    name: tpl.name,
    starred: false,
    updatedAt: Date.now(),
    freeItems: clonedItems,
    connectors: clonedConns,
    strokes: clonedStrokes,
  };
}
