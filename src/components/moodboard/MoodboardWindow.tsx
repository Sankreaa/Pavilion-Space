import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Bold,
  Circle,
  Copy,
  Download,
  ExternalLink,
  Frame,
  Grid3x3,
  Image as ImageIcon,
  Kanban,
  LayoutGrid,
  Link2,
  Bookmark,
  Lock,
  Palette,
  Play,
  Map as MapIcon,
  Maximize,
  Minimize,
  Minus,
  MousePointer2,
  MoveUpRight,
  PanelLeft,
  PenTool,
  Plus,
  Redo2,
  RotateCcw,
  Scan,
  Square,
  Star,
  StickyNote,
  Trash2,
  Type,
  Undo2,
  Unlock,
  Upload,
  X,
} from "lucide-react";
import {
  fetchMoodboardImageDataUrl,
  fetchMoodboardLinkPreview,
  loadMoodboards,
  openExternalUrl,
  saveMoodboards,
  usePavilionPrefs,
} from "../../hooks/useSystem";
import { MOODBOARD_STRINGS } from "../../i18n/moodboardI18n";
import { KanbanWidget } from "./KanbanWidget";
import { MoodboardHome } from "./MoodboardHome";
import { MoodboardMinimap } from "./MoodboardMinimap";
import { MoodboardSidebar } from "./MoodboardSidebar";
import {
  compressImageFile,
  createEmptyBoard,
  createTemplateBoard,
  createBoardFromCustomTemplate,
  DEFAULT_SWATCH_COLORS,
  defaultKanbanColumns,
  extractYoutubeId,
  defaultSize,
  extractUrlFromText,
  GRID_STEP,
  itemCenter,
  loadImg,
  LOCAL_FALLBACK_KEY,
  normalizeStore,
  PEN_COLORS,
  pointsToPath,
  SHAPE_COLORS,
  snapValue,
  SPACE_COLORS,
  STICKY_COLORS,
  uid,
  wrapCanvasText,
  type BoardData,
  type CustomTemplate,
  type FreeItem,
  type FreeItemKind,
  type SpaceData,
  type StoreState,
  type Stroke,
  type TemplateKind,
  type ToolMode,
  type ViewMode,
} from "./moodboardTypes";
import "../../styles/moodboard.css";

interface MarqueeRect {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export function MoodboardWindow() {
  const [prefs] = usePavilionPrefs();
  const s = MOODBOARD_STRINGS[prefs.language] ?? MOODBOARD_STRINGS.en;

  const [store, setStore] = useState<StoreState>(() => {
    const sp: SpaceData = { id: "space_default", name: s.defaultSpace, description: "", color: SPACE_COLORS[0] };
    const initial = createEmptyBoard(s, sp.id);
    return { activeId: initial.id, spaces: [sp], boards: [initial] };
  });
  const [loaded, setLoaded] = useState(false);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved">("saved");
  const [exportedFlag, setExportedFlag] = useState(false);
  const [tplSavedFlag, setTplSavedFlag] = useState(false);
  const [playingYtIds, setPlayingYtIds] = useState<Record<string, boolean>>({});
  const [copiedHex, setCopiedHex] = useState<string | null>(null);

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>("board");
  const [activeSpaceId, setActiveSpaceId] = useState<string>("space_default");
  const [searchQuery, setSearchQuery] = useState("");
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showMinimap, setShowMinimap] = useState(false);

  const [tool, setTool] = useState<ToolMode>("select");
  const [snapToGrid, setSnapToGrid] = useState(true);
  const [penColor, setPenColor] = useState(PEN_COLORS[0]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [arrowFromId, setArrowFromId] = useState<string | null>(null);
  const [showLinkInput, setShowLinkInput] = useState(false);
  const [linkDraft, setLinkDraft] = useState("");
  const [activeStroke, setActiveStroke] = useState<Stroke | null>(null);
  const [marquee, setMarquee] = useState<MarqueeRect | null>(null);

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [spacePressed, setSpacePressed] = useState(false);

  const storeRef = useRef(store);
  storeRef.current = store;
  const zoomRef = useRef(zoom);
  const panRef = useRef(pan);
  zoomRef.current = zoom;
  panRef.current = pan;

  const historyRef = useRef<StoreState[]>([]);
  const futureRef = useRef<StoreState[]>([]);
  const pendingSnapshotRef = useRef<StoreState | null>(null);
  const didMutateRef = useRef(false);
  const [, bumpHistory] = useState(0);

  const panOriginRef = useRef<{ mx: number; my: number; px: number; py: number } | null>(null);
  const dragRef = useRef<{ mx: number; my: number; items: { id: string; ox: number; oy: number }[] } | null>(null);
  const resizeRef = useRef<{ id: string; mx: number; my: number; ow: number; oh: number; ratio: number } | null>(null);
  const marqueeRef = useRef<MarqueeRect | null>(null);
  const drawingRef = useRef<Stroke | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const linkInputRef = useRef<HTMLInputElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const boardRef = useRef<BoardData | null>(null);

  const board = store.boards.find((b) => b.id === store.activeId) ?? store.boards[0];
  boardRef.current = board;
  const activeSpace = store.spaces.find((sp) => sp.id === activeSpaceId) ?? store.spaces[0];

  const commitStore = useCallback((updater: (prev: StoreState) => StoreState, recordHistory = true) => {
    setStore((prev) => {
      const next = updater(prev);
      if (recordHistory) {
        historyRef.current = [...historyRef.current.slice(-49), prev];
        futureRef.current = [];
        bumpHistory((n) => n + 1);
      }
      return next;
    });
  }, []);

  const updateBoard = useCallback((fn: (b: BoardData) => BoardData, recordHistory = true) => {
    commitStore((prev) => ({
      ...prev,
      boards: prev.boards.map((b) => (b.id === prev.activeId ? { ...fn(b), updatedAt: Date.now() } : b)),
    }), recordHistory);
  }, [commitStore]);

  const handleUndo = useCallback(() => {
    if (historyRef.current.length === 0) return;
    const prev = historyRef.current.pop()!;
    futureRef.current.push(storeRef.current);
    setStore(prev);
    bumpHistory((n) => n + 1);
  }, []);

  const handleRedo = useCallback(() => {
    if (futureRef.current.length === 0) return;
    const next = futureRef.current.pop()!;
    historyRef.current.push(storeRef.current);
    setStore(next);
    bumpHistory((n) => n + 1);
  }, []);

  const screenToCanvas = useCallback((clientX: number, clientY: number) => {
    const rect = viewportRef.current?.getBoundingClientRect();
    const lx = clientX - (rect?.left ?? 0);
    const ly = clientY - (rect?.top ?? 0);
    return { x: (lx - panRef.current.x) / zoomRef.current, y: (ly - panRef.current.y) / zoomRef.current };
  }, []);

  const nextZ = useCallback((b: BoardData) => {
    const maxZ = b.freeItems.reduce((m, it) => Math.max(m, it.z ?? 1), 0);
    return maxZ + 1;
  }, []);

  const getCenterSpawn = useCallback((w: number, h: number, offset = 0) => {
    const rect = viewportRef.current?.getBoundingClientRect();
    const cx = ((rect?.width ?? 1000) / 2 - panRef.current.x) / zoomRef.current - w / 2 + offset;
    const cy = ((rect?.height ?? 680) / 2 - panRef.current.y) / zoomRef.current - h / 2 + offset;
    return { x: snapValue(Math.round(cx), snapToGrid), y: snapValue(Math.round(cy), snapToGrid) };
  }, [snapToGrid]);

  const addFreeItem = useCallback((
    kind: Exclude<FreeItemKind, "link">,
    contentOverride?: string,
    dropPt?: { x: number; y: number },
    sizeOverride?: { w: number; h: number }
  ) => {
    const { w, h } = sizeOverride ?? defaultSize(kind);
    const offset = ((boardRef.current?.freeItems.length ?? 0) % 5) * 24;
    const pos = dropPt
      ? { x: snapValue(Math.round(dropPt.x - w / 2), snapToGrid), y: snapValue(Math.round(dropPt.y - h / 2), snapToGrid) }
      : getCenterSpawn(w, h, offset);
    const content = contentOverride ?? (
      kind === "sticky" ? s.newStickyText :
      kind === "text" ? s.newTextPlaceholder :
      kind === "frame" ? s.frameTitle :
      kind === "kanban" ? s.tplKanban : kind === "swatch" ? s.toolSwatch : ""
    );
    const color =
      kind === "sticky" ? STICKY_COLORS[0] :
      kind === "rect" || kind === "circle" ? (prefs.theme === "light" ? "#ffffff" : "#1e293b") :
      undefined;
    const id = uid("fi");
    const newItem: FreeItem = {
      id, kind, x: pos.x, y: pos.y, w, h, z: kind === "frame" ? 0 : nextZ(boardRef.current!),
      content, color,
      kanbanCols: kind === "kanban" ? defaultKanbanColumns(s) : undefined,
      swatchColors: kind === "swatch" ? [...DEFAULT_SWATCH_COLORS] : undefined,
    };
    updateBoard((b) => ({ ...b, freeItems: [...b.freeItems, newItem] }));
    setSelectedIds([id]);
    setTool("select");
  }, [getCenterSpawn, nextZ, prefs.theme, s, snapToGrid, updateBoard]);

  const addImageFromFile = useCallback((file: File, dropPt?: { x: number; y: number }) => {
    void compressImageFile(file).then(({ dataUrl, w, h }) => {
      addFreeItem("image", dataUrl, dropPt, { w, h });
    });
  }, [addFreeItem]);

  const addLinkCard = useCallback((rawUrl: string, dropPt?: { x: number; y: number }) => {
    const url = rawUrl.trim();
    if (!/^https?:\/\//i.test(url)) return;
    const { w, h } = defaultSize("link");
    const offset = ((boardRef.current?.freeItems.length ?? 0) % 5) * 24;
    const pos = dropPt
      ? { x: snapValue(Math.round(dropPt.x - w / 2), snapToGrid), y: snapValue(Math.round(dropPt.y - h / 2), snapToGrid) }
      : getCenterSpawn(w, h, offset);
    const id = uid("lk");
    let host = url;
    try { host = new URL(url).hostname.replace(/^www\./i, ""); } catch {}
    const isYt = /(youtube\.com|youtu\.be)/i.test(url);

    updateBoard((b) => ({
      ...b,
      freeItems: [
        ...b.freeItems,
        {
          id, kind: "link", x: pos.x, y: pos.y, w, h, z: nextZ(b),
          content: url, linkUrl: url, linkTitle: s.loadingPreview,
          linkSite: isYt ? "YouTube" : host, linkImage: null,
          linkFavicon: isYt ? "https://www.youtube.com/favicon.ico" : `https://www.google.com/s2/favicons?sz=64&domain=${encodeURIComponent(host)}`,
          isYoutube: isYt, loading: true,
        },
      ],
    }));
    setSelectedIds([id]);
    setTool("select");

    void fetchMoodboardLinkPreview(url).then((preview) => {
      updateBoard((b) => ({
        ...b,
        freeItems: b.freeItems.map((it) =>
          it.id !== id ? it : preview
            ? { ...it, linkTitle: preview.title, linkSite: preview.site_name, linkImage: preview.image, linkFavicon: preview.favicon, isYoutube: preview.is_youtube, loading: false }
            : { ...it, linkTitle: host, loading: false }
        ),
      }), false);
    });
  }, [getCenterSpawn, nextZ, s.loadingPreview, snapToGrid, updateBoard]);

  const handleDuplicate = useCallback(() => {
    if (selectedIds.length === 0) return;
    const targets = board.freeItems.filter((it) => selectedIds.includes(it.id));
    if (targets.length === 0) return;
    let zCursor = nextZ(board);
    const copies = targets.map((t) => ({ ...t, id: uid("fi"), x: t.x + 24, y: t.y + 24, z: zCursor++, locked: false }));
    updateBoard((b) => ({ ...b, freeItems: [...b.freeItems, ...copies] }));
    setSelectedIds(copies.map((c) => c.id));
  }, [board, nextZ, selectedIds, updateBoard]);

  const handleDeleteSelected = useCallback(() => {
    if (selectedIds.length === 0) return;
    const delSet = new Set(selectedIds);
    updateBoard((b) => ({
      ...b,
      freeItems: b.freeItems.filter((it) => !delSet.has(it.id)),
      connectors: b.connectors.filter((c) => !delSet.has(c.fromId) && !delSet.has(c.toId)),
    }));
    setSelectedIds([]);
  }, [selectedIds, updateBoard]);

  const handleArrangeStickies = useCallback(() => {
    const selItems = board.freeItems.filter((i) => selectedIds.includes(i.id));
    const singleFrame = selItems.length === 1 && selItems[0].kind === "frame" ? selItems[0] : null;
    const selectedStickies = selItems.filter((i) => i.kind === "sticky" && !i.locked);
    const stickies = selectedStickies.length > 1
      ? selectedStickies
      : board.freeItems.filter((it) => {
          if (it.kind !== "sticky" || it.locked) return false;
          if (!singleFrame) return true;
          const cx = it.x + it.w / 2, cy = it.y + it.h / 2;
          return cx >= singleFrame.x && cx <= singleFrame.x + singleFrame.w && cy >= singleFrame.y && cy <= singleFrame.y + singleFrame.h;
        });
    if (stickies.length === 0) return;
    const originX = singleFrame ? singleFrame.x + 24 : Math.min(...stickies.map((i) => i.x));
    const originY = singleFrame ? singleFrame.y + 24 : Math.min(...stickies.map((i) => i.y));
    const cols = singleFrame ? Math.max(1, Math.floor((singleFrame.w - 24) / 216)) : Math.min(4, Math.max(2, Math.ceil(Math.sqrt(stickies.length))));
    const mapPos = new Map<string, { x: number; y: number }>();
    stickies.forEach((st, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      mapPos.set(st.id, { x: snapValue(originX + col * 216, true), y: snapValue(originY + row * 192, true) });
    });
    updateBoard((b) => ({
      ...b,
      freeItems: b.freeItems.map((it) => {
        const p = mapPos.get(it.id);
        return p ? { ...it, x: p.x, y: p.y } : it;
      }),
    }));
  }, [board.freeItems, selectedIds, updateBoard]);

  const handleFitToScreen = useCallback(() => {
    const rect = viewportRef.current?.getBoundingClientRect();
    if (!rect || board.freeItems.length === 0) {
      setZoom(1);
      setPan({ x: 0, y: 0 });
      return;
    }
    const minX = Math.min(...board.freeItems.map((i) => i.x));
    const minY = Math.min(...board.freeItems.map((i) => i.y));
    const maxX = Math.max(...board.freeItems.map((i) => i.x + i.w));
    const maxY = Math.max(...board.freeItems.map((i) => i.y + i.h));
    const bw = Math.max(100, maxX - minX);
    const bh = Math.max(100, maxY - minY);
    const pad = 120;
    const z = Math.min(1.5, Math.max(0.25, Math.min((rect.width - pad) / bw, (rect.height - pad) / bh)));
    const nz = Number(z.toFixed(2));
    setZoom(nz);
    setPan({
      x: Math.round((rect.width - bw * nz) / 2 - minX * nz),
      y: Math.round((rect.height - bh * nz) / 2 - minY * nz),
    });
  }, [board.freeItems]);

  const handleToggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      void document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void loadMoodboards().then((raw) => {
      if (cancelled) return;
      let text = raw;
      if (!text) {
        try { text = window.localStorage.getItem(LOCAL_FALLBACK_KEY); } catch {}
      }
      if (text) {
        try {
          const parsed = JSON.parse(text) as Partial<StoreState>;
          const normalized = normalizeStore(parsed, s);
          setStore(normalized);
          setActiveSpaceId(normalized.spaces[0].id);
        } catch {}
      }
      setLoaded(true);
    });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!loaded) return;
    setSaveStatus("saving");
    const timer = window.setTimeout(() => {
      const json = JSON.stringify(store);
      void saveMoodboards(json).then((ok) => {
        if (!ok || json.length < 1_500_000) {
          try { window.localStorage.setItem(LOCAL_FALLBACK_KEY, json); } catch {}
        }
      }).finally(() => setSaveStatus("saved"));
    }, 350);
    return () => window.clearTimeout(timer);
  }, [store, loaded]);

  useEffect(() => {
    if (showLinkInput) linkInputRef.current?.focus();
  }, [showLinkInput]);

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (viewMode !== "board") return;
      const active = document.activeElement?.tagName;
      if (active === "INPUT" || active === "TEXTAREA") return;
      const items = e.clipboardData?.items;
      if (items) {
        for (const it of items) {
          if (it.type.startsWith("image/")) {
            const file = it.getAsFile();
            if (file) {
              e.preventDefault();
              addImageFromFile(file);
              return;
            }
          }
        }
      }
      const txt = e.clipboardData?.getData("text/plain") ?? "";
      const url = extractUrlFromText(txt);
      if (url) {
        e.preventDefault();
        addLinkCard(url);
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [addImageFromFile, addLinkCard, viewMode]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const active = document.activeElement?.tagName;
      const isTyping = active === "INPUT" || active === "TEXTAREA";
      if (e.key === "Escape") {
        setShowLinkInput(false);
        setArrowFromId(null);
        setTool("select");
        return;
      }
      if (viewMode !== "board") return;
      if (e.code === "Space" && !isTyping) {
        e.preventDefault();
        setSpacePressed(true);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && !isTyping) {
        const k = e.key.toLowerCase();
        if (k === "z" && !e.shiftKey) { e.preventDefault(); handleUndo(); }
        else if (k === "y" || (k === "z" && e.shiftKey)) { e.preventDefault(); handleRedo(); }
        else if (k === "d") { e.preventDefault(); handleDuplicate(); }
        else if (k === "a") {
          e.preventDefault();
          setSelectedIds((boardRef.current?.freeItems ?? []).map((it) => it.id));
        }
        else if (k === "=" || k === "+") { e.preventDefault(); setZoom((z) => Math.min(3, Number((z + 0.15).toFixed(2)))); }
        else if (k === "-") { e.preventDefault(); setZoom((z) => Math.max(0.25, Number((z - 0.15).toFixed(2)))); }
        else if (k === "0") { e.preventDefault(); setZoom(1); setPan({ x: 0, y: 0 }); }
      } else if (e.shiftKey && e.key === "!" && !isTyping) {
        e.preventDefault();
        handleFitToScreen();
      } else if ((e.key === "Delete" || e.key === "Backspace") && !isTyping && selectedIds.length > 0) {
        e.preventDefault();
        handleDeleteSelected();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") setSpacePressed(false);
    };
    const onBlur = () => setSpacePressed(false);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [handleDeleteSelected, handleDuplicate, handleFitToScreen, handleRedo, handleUndo, selectedIds.length, viewMode]);

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (drawingRef.current) {
        const pt = screenToCanvas(e.clientX, e.clientY);
        drawingRef.current = { ...drawingRef.current, points: [...drawingRef.current.points, pt] };
        setActiveStroke(drawingRef.current);
        return;
      }
      if (marqueeRef.current) {
        const pt = screenToCanvas(e.clientX, e.clientY);
        marqueeRef.current = { ...marqueeRef.current, x2: pt.x, y2: pt.y };
        setMarquee(marqueeRef.current);
        return;
      }
      if (resizeRef.current) {
        const r = resizeRef.current;
        const dw = (e.clientX - r.mx) / zoomRef.current;
        const dh = (e.clientY - r.my) / zoomRef.current;
        let nw = Math.max(96, snapValue(Math.round(r.ow + dw), snapToGrid));
        let nh = Math.max(48, snapValue(Math.round(r.oh + dh), snapToGrid));
        if (e.shiftKey && r.ratio > 0) {
          nh = Math.max(48, snapValue(Math.round(nw / r.ratio), snapToGrid));
        }
        didMutateRef.current = true;
        updateBoard((b) => ({
          ...b,
          freeItems: b.freeItems.map((it) => (it.id === r.id ? { ...it, w: nw, h: nh } : it)),
        }), false);
        return;
      }
      if (dragRef.current) {
        const d = dragRef.current;
        const dx = (e.clientX - d.mx) / zoomRef.current;
        const dy = (e.clientY - d.my) / zoomRef.current;
        const posMap = new Map<string, { x: number; y: number }>();
        for (const it of d.items) {
          posMap.set(it.id, {
            x: snapValue(Math.round(it.ox + dx), snapToGrid),
            y: snapValue(Math.round(it.oy + dy), snapToGrid),
          });
        }
        didMutateRef.current = true;
        updateBoard((b) => ({
          ...b,
          freeItems: b.freeItems.map((it) => {
            const p = posMap.get(it.id);
            return p ? { ...it, x: p.x, y: p.y } : it;
          }),
        }), false);
        return;
      }
      if (panOriginRef.current) {
        const o = panOriginRef.current;
        setPan({ x: o.px + (e.clientX - o.mx), y: o.py + (e.clientY - o.my) });
      }
    };
    const onUp = () => {
      if (drawingRef.current) {
        const finished = drawingRef.current;
        drawingRef.current = null;
        setActiveStroke(null);
        if (finished.points.length > 1) {
          updateBoard((b) => ({ ...b, strokes: [...b.strokes, finished] }));
        }
      }
      if (marqueeRef.current) {
        const m = marqueeRef.current;
        marqueeRef.current = null;
        setMarquee(null);
        const rx1 = Math.min(m.x1, m.x2), rx2 = Math.max(m.x1, m.x2);
        const ry1 = Math.min(m.y1, m.y2), ry2 = Math.max(m.y1, m.y2);
        if (rx2 - rx1 > 4 || ry2 - ry1 > 4) {
          const hits = (boardRef.current?.freeItems ?? [])
            .filter((it) => it.x + it.w >= rx1 && it.x <= rx2 && it.y + it.h >= ry1 && it.y <= ry2)
            .map((it) => it.id);
          setSelectedIds(hits);
        }
      }
      if (pendingSnapshotRef.current && didMutateRef.current) {
        historyRef.current = [...historyRef.current.slice(-49), pendingSnapshotRef.current];
        futureRef.current = [];
        bumpHistory((n) => n + 1);
      }
      pendingSnapshotRef.current = null;
      didMutateRef.current = false;
      resizeRef.current = null;
      dragRef.current = null;
      panOriginRef.current = null;
      setIsPanning(false);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, [screenToCanvas, snapToGrid, updateBoard]);

  const handleViewportMouseDown = (e: React.MouseEvent) => {
    if (e.button === 1 || e.button === 2 || (e.button === 0 && spacePressed)) {
      e.preventDefault();
      panOriginRef.current = { mx: e.clientX, my: e.clientY, px: pan.x, py: pan.y };
      setIsPanning(true);
      return;
    }
    if (e.button !== 0) return;
    if (tool === "pen") {
      const pt = screenToCanvas(e.clientX, e.clientY);
      const st: Stroke = { id: uid("st"), color: penColor, width: 3, points: [pt] };
      drawingRef.current = st;
      setActiveStroke(st);
      return;
    }
    if (e.shiftKey && tool === "select") {
      const pt = screenToCanvas(e.clientX, e.clientY);
      const rect: MarqueeRect = { x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y };
      marqueeRef.current = rect;
      setMarquee(rect);
      return;
    }
    setSelectedIds([]);
    if (tool === "arrow") { setArrowFromId(null); return; }
    panOriginRef.current = { mx: e.clientX, my: e.clientY, px: pan.x, py: pan.y };
    setIsPanning(true);
  };

  useEffect(() => {
    const el = viewportRef.current;
    if (!el || viewMode !== "board") return;
    const onWheelNative = (e: WheelEvent) => {
      const target = e.target as HTMLElement | null;
      if (!e.ctrlKey && !e.metaKey && target) {
        const scrollable = target.closest("textarea, .mb-kanban-cards, .mb-kanban-cols") as HTMLElement | null;
        if (scrollable && scrollable.scrollHeight > scrollable.clientHeight + 2) return;
      }
      e.preventDefault();
      if (e.shiftKey && !e.ctrlKey && !e.metaKey) {
        const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        setPan((prev) => ({ x: prev.x - delta, y: prev.y }));
        return;
      }
      const rect = el.getBoundingClientRect();
      const cursorX = e.clientX - rect.left;
      const cursorY = e.clientY - rect.top;
      const oldZoom = zoomRef.current;
      const oldPan = panRef.current;
      const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1;
      const nextZoom = Math.min(3, Math.max(0.25, Number((oldZoom * factor).toFixed(3))));
      if (nextZoom === oldZoom) return;
      const worldX = (cursorX - oldPan.x) / oldZoom;
      const worldY = (cursorY - oldPan.y) / oldZoom;
      setZoom(nextZoom);
      setPan({
        x: Math.round(cursorX - worldX * nextZoom),
        y: Math.round(cursorY - worldY * nextZoom),
      });
    };
    el.addEventListener("wheel", onWheelNative, { passive: false });
    return () => el.removeEventListener("wheel", onWheelNative);
  }, [viewMode]);

  const handleCreateFromTemplate = (tpl: TemplateKind, spaceId: string) => {
    const nb = createTemplateBoard(tpl, s, spaceId);
    commitStore((prev) => ({ ...prev, activeId: nb.id, boards: [...prev.boards, nb] }));
    setViewMode("board");
    setSelectedIds([]);
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const handleSaveAsTemplate = () => {
    const tpl: CustomTemplate = {
      id: uid("tpl"),
      name: board.name || s.defaultProject,
      createdAt: Date.now(),
      freeItems: board.freeItems.map((it) => ({
        ...it,
        swatchColors: it.swatchColors ? [...it.swatchColors] : undefined,
        kanbanCols: it.kanbanCols
          ? it.kanbanCols.map((c) => ({ ...c, cards: c.cards.map((cd) => ({ ...cd })) }))
          : undefined,
      })),
      connectors: board.connectors.map((c) => ({ ...c })),
      strokes: board.strokes.map((st) => ({ ...st, points: st.points.map((p) => ({ ...p })) })),
    };
    commitStore((prev) => ({
      ...prev,
      customTemplates: [tpl, ...(prev.customTemplates ?? [])],
    }), false);
    setTplSavedFlag(true);
    window.setTimeout(() => setTplSavedFlag(false), 1800);
  };

  const handleCreateFromCustomTemplate = (tpl: CustomTemplate, spaceId: string) => {
    const next = createBoardFromCustomTemplate(tpl, spaceId);
    commitStore((prev) => ({
      ...prev,
      activeId: next.id,
      boards: [next, ...prev.boards],
    }), false);
    setSelectedIds([]);
    setViewMode("board");
  };

  const handleDeleteCustomTemplate = (tplId: string) => {
    commitStore((prev) => ({
      ...prev,
      customTemplates: (prev.customTemplates ?? []).filter((ct) => ct.id !== tplId),
    }), false);
  };

  const handleToggleStar = (boardId: string) => {
    commitStore((prev) => ({
      ...prev,
      boards: prev.boards.map((b) => (b.id === boardId ? { ...b, starred: !b.starred } : b)),
    }), false);
  };

  const handleCreateSpace = () => {
    const color = SPACE_COLORS[store.spaces.length % SPACE_COLORS.length];
    const sp: SpaceData = { id: uid("space"), name: `${s.spaces} ${store.spaces.length + 1}`, description: "", color };
    commitStore((prev) => ({ ...prev, spaces: [...prev.spaces, sp] }), false);
    setActiveSpaceId(sp.id);
    setViewMode("space");
  };

  const handleDeleteSpace = (spaceId: string) => {
    if (store.spaces.length <= 1) return;
    const fallback = store.spaces.find((sp) => sp.id !== spaceId)!;
    commitStore((prev) => ({
      ...prev,
      spaces: prev.spaces.filter((sp) => sp.id !== spaceId),
      boards: prev.boards.map((b) => (b.spaceId === spaceId ? { ...b, spaceId: fallback.id } : b)),
    }));
    if (activeSpaceId === spaceId) setActiveSpaceId(fallback.id);
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(board, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(board.name || "moodboard").replace(/[^a-zA-Z0-9_-]+/g, "_")}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setExportedFlag(true);
    window.setTimeout(() => setExportedFlag(false), 1600);
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    void file.text().then((txt) => {
      try {
        const parsed = JSON.parse(txt) as Partial<BoardData>;
        const imported: BoardData = {
          id: uid("board"),
          spaceId: board.spaceId,
          name: parsed.name ?? s.defaultProject,
          starred: false,
          updatedAt: Date.now(),
          freeItems: Array.isArray(parsed.freeItems) ? parsed.freeItems : [],
          connectors: Array.isArray(parsed.connectors) ? parsed.connectors : [],
          strokes: Array.isArray(parsed.strokes) ? parsed.strokes : [],
        };
        commitStore((prev) => ({ ...prev, activeId: imported.id, boards: [...prev.boards, imported] }));
        setViewMode("board");
      } catch {}
    });
  };

  const handleExportPng = async () => {
    const items = [...board.freeItems].sort((a, b) => a.z - b.z);
    const pad = 64;
    let minX = 0, minY = 0, maxX = 1200, maxY = 760;
    if (items.length > 0) {
      minX = Math.min(...items.map((i) => i.x));
      minY = Math.min(...items.map((i) => i.y));
      maxX = Math.max(...items.map((i) => i.x + i.w));
      maxY = Math.max(...items.map((i) => i.y + i.h));
    }
    const cw = Math.max(800, maxX - minX + pad * 2);
    const ch = Math.max(520, maxY - minY + pad * 2);
    const canvas = document.createElement("canvas");
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dark = prefs.theme !== "light";
    ctx.fillStyle = dark ? "#11141c" : "#f6f7f9";
    ctx.fillRect(0, 0, cw, ch);
    ctx.strokeStyle = dark ? "rgba(255,255,255,0.05)" : "rgba(15,23,42,0.06)";
    ctx.lineWidth = 1;
    for (let x = 0; x < cw; x += GRID_STEP) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, ch); ctx.stroke(); }
    for (let y = 0; y < ch; y += GRID_STEP) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(cw, y); ctx.stroke(); }
    ctx.fillStyle = dark ? "rgba(255,255,255,0.14)" : "rgba(15,23,42,0.16)";
    for (let x = 0; x < cw; x += GRID_STEP) {
      for (let y = 0; y < ch; y += GRID_STEP) {
        ctx.beginPath(); ctx.arc(x, y, 1.2, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.save();
    ctx.translate(pad - minX, pad - minY);
    for (const c of board.connectors) {
      const a = board.freeItems.find((i) => i.id === c.fromId);
      const b = board.freeItems.find((i) => i.id === c.toId);
      if (!a || !b) continue;
      const ca = itemCenter(a), cb = itemCenter(b);
      ctx.strokeStyle = c.color || "#3b82f6";
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(ca.x, ca.y); ctx.lineTo(cb.x, cb.y); ctx.stroke();
    }
    for (const it of items) {
      const fSize = it.fontSize === "lg" ? 19 : it.fontSize === "sm" ? 12 : 14;
      const fWeight = it.fontWeight === "bold" ? "700" : "500";
      if (it.kind === "frame") {
        ctx.fillStyle = dark ? "rgba(96,165,250,0.06)" : "rgba(37,99,235,0.04)";
        ctx.strokeStyle = dark ? "rgba(96,165,250,0.35)" : "rgba(37,99,235,0.35)";
        ctx.setLineDash([6, 4]);
        ctx.strokeRect(it.x, it.y, it.w, it.h);
        ctx.fillRect(it.x, it.y, it.w, it.h);
        ctx.setLineDash([]);
        ctx.fillStyle = dark ? "#cbd5e1" : "#475569";
        ctx.font = "600 12px Inter, system-ui, sans-serif";
        ctx.fillText(it.content || s.frameTitle, it.x + 4, it.y - 8);
      } else if (it.kind === "sticky") {
        ctx.fillStyle = it.color ?? "#fef08a";
        ctx.fillRect(it.x, it.y, it.w, it.h);
        ctx.fillStyle = "#1e293b";
        ctx.font = `${fWeight} ${fSize}px Inter, system-ui, sans-serif`;
        wrapCanvasText(ctx, it.content, it.x + 12, it.y + 26, it.w - 24, fSize + 6, 8);
      } else if (it.kind === "rect") {
        ctx.fillStyle = it.color ?? "#ffffff";
        ctx.fillRect(it.x, it.y, it.w, it.h);
      } else if (it.kind === "circle") {
        ctx.fillStyle = it.color ?? "#ffffff";
        ctx.beginPath();
        ctx.ellipse(it.x + it.w / 2, it.y + it.h / 2, it.w / 2, it.h / 2, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (it.kind === "text") {
        ctx.fillStyle = dark ? "#f1f5f9" : "#111827";
        ctx.font = `${fWeight} ${fSize + 1}px Inter, system-ui, sans-serif`;
        wrapCanvasText(ctx, it.content, it.x + 8, it.y + 24, it.w - 16, fSize + 7, 6);
      } else if (it.kind === "image") {
        const img = await loadImg(it.content);
        if (img) ctx.drawImage(img, it.x, it.y, it.w, it.h);
      } else if (it.kind === "link") {
        ctx.fillStyle = dark ? "#191d28" : "#ffffff";
        ctx.fillRect(it.x, it.y, it.w, it.h);
        if (it.linkImage) {
          const safeSrc = it.linkImage.startsWith("data:")
            ? it.linkImage
            : (await fetchMoodboardImageDataUrl(it.linkImage)) ?? null;
          if (safeSrc) {
            const img = await loadImg(safeSrc);
            if (img) ctx.drawImage(img, it.x + 10, it.y + 10, it.w - 20, it.h - 90);
          }
        }
        ctx.fillStyle = dark ? "#94a3b8" : "#64748b";
        ctx.font = "600 12px Inter, system-ui, sans-serif";
        ctx.fillText(it.linkSite || "", it.x + 12, it.y + it.h - 56);
        ctx.fillStyle = dark ? "#f1f5f9" : "#111827";
        ctx.font = "700 14px Inter, system-ui, sans-serif";
        wrapCanvasText(ctx, it.linkTitle || it.linkUrl || "", it.x + 12, it.y + it.h - 36, it.w - 24, 18, 2);
      } else if (it.kind === "swatch") {
        ctx.fillStyle = dark ? "#191d28" : "#ffffff";
        ctx.fillRect(it.x, it.y, it.w, it.h);
        ctx.strokeStyle = dark ? "rgba(255,255,255,0.12)" : "rgba(15,23,42,0.12)";
        ctx.strokeRect(it.x, it.y, it.w, it.h);
        ctx.fillStyle = dark ? "#f1f5f9" : "#111827";
        ctx.font = "700 13px Inter, system-ui, sans-serif";
        ctx.fillText(it.content || s.toolSwatch, it.x + 12, it.y + 24);
        const colors = it.swatchColors ?? DEFAULT_SWATCH_COLORS;
        const swW = colors.length > 0 ? (it.w - 24 - (colors.length - 1) * 6) / colors.length : 48;
        colors.forEach((hex, ci) => {
          const sx = it.x + 12 + ci * (swW + 6);
          ctx.fillStyle = hex;
          ctx.fillRect(sx, it.y + 36, swW, it.h - 68);
          ctx.fillStyle = dark ? "#cbd5e1" : "#334155";
          ctx.font = "600 10px monospace";
          ctx.fillText(hex.toUpperCase(), sx, it.y + it.h - 14);
        });
      } else if (it.kind === "kanban") {
        ctx.fillStyle = dark ? "#191d28" : "#ffffff";
        ctx.fillRect(it.x, it.y, it.w, it.h);
        ctx.strokeStyle = dark ? "rgba(255,255,255,0.12)" : "rgba(15,23,42,0.12)";
        ctx.strokeRect(it.x, it.y, it.w, it.h);
        ctx.fillStyle = dark ? "#f1f5f9" : "#111827";
        ctx.font = "700 14px Inter, system-ui, sans-serif";
        ctx.fillText(it.content || s.tplKanban, it.x + 14, it.y + 26);
        const cols = it.kanbanCols ?? [];
        const colW = cols.length > 0 ? Math.max(150, (it.w - 24 - (cols.length - 1) * 10) / cols.length) : 180;
        cols.forEach((col, ci) => {
          const cx = it.x + 12 + ci * (colW + 10);
          const cy = it.y + 40;
          const chCol = it.h - 52;
          ctx.fillStyle = dark ? "#232836" : "#ecebe6";
          ctx.fillRect(cx, cy, colW, chCol);
          ctx.fillStyle = col.accent || "#3b82f6";
          ctx.beginPath();
          ctx.arc(cx + 12, cy + 16, 4, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = dark ? "#f1f5f9" : "#111827";
          ctx.font = "700 12px Inter, system-ui, sans-serif";
          ctx.fillText(`${col.title} (${col.cards.length})`, cx + 22, cy + 20);
          let cardY = cy + 32;
          for (const cd of col.cards) {
            if (cardY + 46 > cy + chCol) break;
            ctx.fillStyle = dark ? "#191d28" : "#ffffff";
            ctx.fillRect(cx + 8, cardY, colW - 16, 44);
            ctx.fillStyle = dark ? "#f1f5f9" : "#111827";
            ctx.font = "500 11.5px Inter, system-ui, sans-serif";
            ctx.fillText(cd.title.slice(0, 28), cx + 14, cardY + 17);
            ctx.fillStyle = cd.tagColor || "#3b82f6";
            ctx.fillRect(cx + 14, cardY + 24, Math.max(28, cd.tag.length * 8 + 10), 14);
            ctx.fillStyle = "#ffffff";
            ctx.font = "700 9.5px Inter, system-ui, sans-serif";
            ctx.fillText(cd.tag, cx + 19, cardY + 34);
            cardY += 50;
          }
        });
      }
    }
    for (const st of board.strokes) {
      if (st.points.length < 2) continue;
      ctx.strokeStyle = st.color;
      ctx.lineWidth = st.width;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      st.points.forEach((p, idx) => { if (idx === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
      ctx.stroke();
    }
    ctx.restore();
    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = `${(board.name || "moodboard").replace(/[^a-zA-Z0-9_-]+/g, "_")}.png`;
    a.click();
  };

  const selectedItem = selectedIds.length === 1 ? (board.freeItems.find((i) => i.id === selectedIds[0]) ?? null) : null;
  const anySelectedLocked = selectedIds.length > 0 && board.freeItems.some((i) => selectedIds.includes(i.id) && i.locked);
  const canUndo = historyRef.current.length > 0;
  const canRedo = futureRef.current.length > 0;
  const sortedItems = useMemo(
    () => [...board.freeItems].sort((a, b) => (a.z ?? 1) - (b.z ?? 1)),
    [board.freeItems],
  );
  const itemById = useMemo(
    () => new Map(board.freeItems.map((i) => [i.id, i])),
    [board.freeItems],
  );
  const allStrokes = useMemo(
    () => (activeStroke ? [...board.strokes, activeStroke] : board.strokes),
    [board.strokes, activeStroke],
  );

  const handleToggleLock = () => {
    if (selectedIds.length === 0) return;
    const nextLocked = !anySelectedLocked;
    const selSet = new Set(selectedIds);
    updateBoard((b) => ({
      ...b,
      freeItems: b.freeItems.map((it) => (selSet.has(it.id) ? { ...it, locked: nextLocked } : it)),
    }));
  };

  const handleBringFront = () => {
    if (selectedIds.length === 0) return;
    const selSet = new Set(selectedIds);
    updateBoard((b) => {
      let z = nextZ(b);
      return { ...b, freeItems: b.freeItems.map((it) => (selSet.has(it.id) ? { ...it, z: z++ } : it)) };
    });
  };

  const handleSendBack = () => {
    if (selectedIds.length === 0) return;
    const selSet = new Set(selectedIds);
    updateBoard((b) => {
      const minZ = b.freeItems.reduce((m, it) => Math.min(m, it.z ?? 1), 1);
      return { ...b, freeItems: b.freeItems.map((it) => (selSet.has(it.id) ? { ...it, z: minZ - 1 } : it)) };
    });
  };

  return (
    <div className={`mb-root theme-${prefs.theme}`}>
      <header className="mb-header">
        <div className="mb-header-left">
          <button type="button" className={`mb-icon-btn${sidebarOpen ? " is-active" : ""}`} title={s.toggleSidebar} onClick={() => setSidebarOpen((v) => !v)}>
            <PanelLeft size={16} />
          </button>
          {viewMode === "board" ? (
            <>
              <input className="mb-board-title" value={board.name} onChange={(e) => { const val = e.target.value; updateBoard((b) => ({ ...b, name: val }), false); }} />
              <button type="button" className={`mb-icon-btn${board.starred ? " is-starred" : ""}`} title={s.starBoard} onClick={() => handleToggleStar(board.id)}>
                <Star size={15} fill={board.starred ? "currentColor" : "none"} />
              </button>
              <span className="mb-save-pill">{saveStatus === "saving" ? s.saving : s.saved}</span>
            </>
          ) : (
            <span className="mb-header-crumb">{viewMode === "home" ? s.home : activeSpace?.name ?? s.spaces}</span>
          )}
        </div>
        <div className="mb-header-right">
          {viewMode === "board" && (
            <>
              <button type="button" className="mb-icon-btn" title={s.undo} disabled={!canUndo} onClick={handleUndo}><Undo2 size={15} /></button>
              <button type="button" className="mb-icon-btn" title={s.redo} disabled={!canRedo} onClick={handleRedo}><Redo2 size={15} /></button>
              <button type="button" className={`mb-icon-btn${snapToGrid ? " is-active" : ""}`} title={s.toolSnap} onClick={() => setSnapToGrid((v) => !v)}><Grid3x3 size={15} /></button>
              <button type="button" className="mb-icon-btn" title={s.toolArrangeGrid} onClick={handleArrangeStickies}><LayoutGrid size={15} /></button>
              <button type="button" className="mb-icon-btn" title={s.importJson} onClick={() => importInputRef.current?.click()}><Upload size={15} /></button>
              <button type="button" className="mb-btn" title={s.saveAsTemplate} onClick={handleSaveAsTemplate}><Bookmark size={14} /> {tplSavedFlag ? s.templateSaved : s.saveAsTemplate}</button>
              <button type="button" className="mb-btn" onClick={() => void handleExportPng()}><Download size={14} /> PNG</button>
              <button type="button" className="mb-btn" onClick={handleExportJson}><Download size={14} /> {exportedFlag ? s.exported : "JSON"}</button>
            </>
          )}
          <button type="button" className="mb-icon-btn" title={s.toggleFullscreen} onClick={handleToggleFullscreen}>
            {isFullscreen ? <Minimize size={15} /> : <Maximize size={15} />}
          </button>
        </div>
      </header>

      <input ref={fileInputRef} type="file" accept="image/*" style={{ display: "none" }} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) addImageFromFile(f); }} />
      <input ref={importInputRef} type="file" accept="application/json,.json" style={{ display: "none" }} onChange={handleImportJson} />

      <div className="mb-body">
        <MoodboardSidebar
          open={sidebarOpen}
          viewMode={viewMode}
          activeBoardId={board.id}
          activeSpaceId={activeSpaceId}
          spaces={store.spaces}
          boards={store.boards}
          searchQuery={searchQuery}
          s={s}
          onSearchChange={setSearchQuery}
          onGoHome={() => setViewMode("home")}
          onOpenSpace={(spId) => { setActiveSpaceId(spId); setViewMode("space"); }}
          onOpenBoard={(bId) => { commitStore((prev) => ({ ...prev, activeId: bId }), false); setSelectedIds([]); setViewMode("board"); }}
          onToggleStar={handleToggleStar}
          onCreateBoard={(spId) => handleCreateFromTemplate("blank", spId)}
          onCreateSpace={handleCreateSpace}
          onDeleteSpace={handleDeleteSpace}
        />

        {viewMode !== "board" ? (
          <MoodboardHome
            mode={viewMode}
            space={activeSpace ?? null}
            spaces={store.spaces}
            boards={store.boards}
            customTemplates={store.customTemplates ?? []}
            searchQuery={searchQuery}
            s={s}
            onSearchChange={setSearchQuery}
            onCreateFromTemplate={handleCreateFromTemplate}
            onCreateFromCustomTemplate={handleCreateFromCustomTemplate}
            onDeleteCustomTemplate={handleDeleteCustomTemplate}
            onOpenBoard={(bId) => { commitStore((prev) => ({ ...prev, activeId: bId }), false); setSelectedIds([]); setViewMode("board"); }}
            onToggleStar={handleToggleStar}
            onUpdateSpace={(spId, patch) => {
              commitStore((prev) => ({
                ...prev,
                spaces: prev.spaces.map((sp) => (sp.id === spId ? { ...sp, ...patch } : sp)),
              }), false);
            }}
          />
        ) : (
          <div className="mb-canvas-wrap">
            <div className="mb-toolbar">
              <button type="button" className={`mb-tool-btn${tool === "select" ? " is-active" : ""}`} title={s.toolSelect} onClick={() => { setTool("select"); setArrowFromId(null); }}><MousePointer2 size={16} /></button>
              <button type="button" className="mb-tool-btn" title={s.toolSticky} onClick={() => addFreeItem("sticky")}><StickyNote size={16} /></button>
              <button type="button" className="mb-tool-btn" title={s.toolText} onClick={() => addFreeItem("text")}><Type size={16} /></button>
              <button type="button" className="mb-tool-btn" title={s.toolImage} onClick={() => fileInputRef.current?.click()}><ImageIcon size={16} /></button>
              <button type="button" className={`mb-tool-btn${showLinkInput ? " is-active" : ""}`} title={s.toolLink} onClick={() => { setShowLinkInput((v) => !v); window.setTimeout(() => linkInputRef.current?.focus(), 30); }}><Link2 size={16} /></button>
              <div className="mb-tool-sep" />
              <button type="button" className="mb-tool-btn" title={s.toolRect} onClick={() => addFreeItem("rect")}><Square size={16} /></button>
              <button type="button" className="mb-tool-btn" title={s.toolCircle} onClick={() => addFreeItem("circle")}><Circle size={16} /></button>
              <button type="button" className="mb-tool-btn" title={s.toolFrame} onClick={() => addFreeItem("frame")}><Frame size={16} /></button>
              <button type="button" className="mb-tool-btn" title={s.toolKanban} onClick={() => addFreeItem("kanban")}><Kanban size={16} /></button>
              <button type="button" className="mb-tool-btn" title={s.toolSwatch} onClick={() => addFreeItem("swatch")}><Palette size={16} /></button>
              <div className="mb-tool-sep" />
              <button type="button" className={`mb-tool-btn${tool === "arrow" ? " is-active" : ""}`} title={s.toolArrow} onClick={() => { setTool((cur) => (cur === "arrow" ? "select" : "arrow")); setArrowFromId(null); }}><MoveUpRight size={16} /></button>
              <button type="button" className={`mb-tool-btn${tool === "pen" ? " is-active" : ""}`} title={s.toolPen} onClick={() => { setTool((cur) => (cur === "pen" ? "select" : "pen")); setArrowFromId(null); }}><PenTool size={16} /></button>
            </div>

            {tool === "pen" && (
              <div className="mb-pen-bar">
                {PEN_COLORS.map((c) => (<button key={c} type="button" className={`mb-color-dot${penColor === c ? " is-active" : ""}`} style={{ background: c }} onClick={() => setPenColor(c)} />))}
                {board.strokes.length > 0 && (<button type="button" className="mb-btn" onClick={() => updateBoard((b) => ({ ...b, strokes: [] }))}>{s.remove}</button>)}
              </div>
            )}

            {showLinkInput && (
              <form className="mb-link-popover" onSubmit={(e) => { e.preventDefault(); if (linkDraft.trim()) { addLinkCard(linkDraft.trim()); setLinkDraft(""); setShowLinkInput(false); } }}>
                <input ref={linkInputRef} type="text" value={linkDraft} onChange={(e) => setLinkDraft(e.target.value)} placeholder={s.addLinkPlaceholder} />
                <button type="submit" className="mb-btn is-primary">{s.addLinkBtn}</button>
                <button type="button" className="mb-icon-btn" onClick={() => setShowLinkInput(false)}><X size={14} /></button>
              </form>
            )}

            {selectedIds.length > 0 && (
              <div className="mb-sel-bar">
                {selectedIds.length > 1 && <span className="mb-sel-count">{selectedIds.length}</span>}
                {selectedItem && (selectedItem.kind === "sticky" || selectedItem.kind === "rect" || selectedItem.kind === "circle" || selectedItem.kind === "frame") && (
                  <div className="mb-sel-colors">
                    {(selectedItem.kind === "sticky" ? STICKY_COLORS : SHAPE_COLORS).map((c) => (
                      <button key={c} type="button" className={`mb-color-dot${selectedItem.color === c ? " is-active" : ""}`} style={{ background: c }} onClick={() => updateBoard((b) => ({ ...b, freeItems: b.freeItems.map((it) => (it.id === selectedItem.id ? { ...it, color: c } : it)) }))} />
                    ))}
                  </div>
                )}
                {selectedItem && (selectedItem.kind === "sticky" || selectedItem.kind === "text") && (
                  <div className="mb-sel-text">
                    {(["sm", "md", "lg"] as const).map((sz) => (
                      <button key={sz} type="button" className={`mb-size-btn${(selectedItem.fontSize ?? "md") === sz ? " is-active" : ""}`} onClick={() => updateBoard((b) => ({ ...b, freeItems: b.freeItems.map((it) => (it.id === selectedItem.id ? { ...it, fontSize: sz } : it)) }))}>
                        {sz === "sm" ? "S" : sz === "md" ? "M" : "L"}
                      </button>
                    ))}
                    <button type="button" className={`mb-icon-btn${selectedItem.fontWeight === "bold" ? " is-active" : ""}`} title={s.bold} onClick={() => updateBoard((b) => ({ ...b, freeItems: b.freeItems.map((it) => it.id === selectedItem.id ? { ...it, fontWeight: it.fontWeight === "bold" ? "normal" : "bold" } : it) }))}><Bold size={14} /></button>
                  </div>
                )}
                <button type="button" className={`mb-icon-btn${anySelectedLocked ? " is-active" : ""}`} title={anySelectedLocked ? s.unlockItem : s.lockItem} onClick={handleToggleLock}>{anySelectedLocked ? <Unlock size={14} /> : <Lock size={14} />}</button>
                <button type="button" className="mb-icon-btn" title={s.duplicate} onClick={handleDuplicate}><Copy size={14} /></button>
                <button type="button" className="mb-icon-btn" title={s.bringFront} onClick={handleBringFront}><ArrowUp size={14} /></button>
                <button type="button" className="mb-icon-btn" title={s.sendBack} onClick={handleSendBack}><ArrowDown size={14} /></button>
                <button type="button" className="mb-icon-btn is-danger" title={s.remove} onClick={handleDeleteSelected}><Trash2 size={14} /></button>
              </div>
            )}

            <div
              ref={viewportRef}
              className={`mb-viewport${isPanning ? " is-panning" : ""}${spacePressed ? " is-space-pan" : ""}${tool === "pen" ? " is-pen" : ""}`}
              style={{ backgroundPosition: `${pan.x}px ${pan.y}px`, backgroundSize: `${GRID_STEP * zoom}px ${GRID_STEP * zoom}px` }}
              onMouseDown={handleViewportMouseDown}
              onContextMenu={(e) => e.preventDefault()}
              onDoubleClick={(e) => {
                if (tool !== "select") return;
                const el = e.target as HTMLElement;
                if (el !== viewportRef.current && !el.classList.contains("mb-stage")) return;
                addFreeItem("sticky", undefined, screenToCanvas(e.clientX, e.clientY));
              }}
              onDragOver={(e) => { e.preventDefault(); }}
              onDrop={(e) => {
                e.preventDefault();
                const pt = screenToCanvas(e.clientX, e.clientY);
                const file = e.dataTransfer.files?.[0];
                if (file && file.type.startsWith("image/")) { addImageFromFile(file, pt); return; }
                const txt = e.dataTransfer.getData("text/plain")?.trim();
                if (txt && /^https?:\/\//i.test(txt)) addLinkCard(txt, pt);
              }}
            >
              <div className="mb-stage" style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}>
                <svg className="mb-svg-layer" width="1" height="1" style={{ overflow: "visible" }}>
                  <defs>
                    <marker id="mb-arrow-head" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                      <path d="M 0 1 L 10 5 L 0 9 z" fill="currentColor" />
                    </marker>
                  </defs>
                  {board.connectors.map((cn) => {
                    const a = itemById.get(cn.fromId), b = itemById.get(cn.toId);
                    if (!a || !b) return null;
                    return (
                      <line key={cn.id} x1={a.x + a.w / 2} y1={a.y + a.h / 2} x2={b.x + b.w / 2} y2={b.y + b.h / 2}
                        stroke={cn.color ?? "#6366f1"} strokeWidth={2.5} markerEnd="url(#mb-arrow-head)"
                        style={{ pointerEvents: "stroke", cursor: "pointer", color: cn.color ?? "#6366f1" }}
                        onClick={(e) => { e.stopPropagation(); updateBoard((bd) => ({ ...bd, connectors: bd.connectors.filter((c) => c.id !== cn.id) })); }}
                      />
                    );
                  })}
                  {allStrokes.map((st) => (
                    <path key={st.id} d={pointsToPath(st.points)} fill="none" stroke={st.color} strokeWidth={st.width} strokeLinecap="round" strokeLinejoin="round" />
                  ))}
                </svg>

                {marquee && (
                  <div className="mb-marquee" style={{ left: Math.min(marquee.x1, marquee.x2), top: Math.min(marquee.y1, marquee.y2), width: Math.abs(marquee.x2 - marquee.x1), height: Math.abs(marquee.y2 - marquee.y1) }} />
                )}

                {sortedItems.map((item) => {
                  const isSelected = selectedIds.includes(item.id);
                  const isArrowSource = arrowFromId === item.id;
                  const textClasses = `mb-text-${item.fontSize ?? "md"}${item.fontWeight === "bold" ? " mb-text-bold" : ""}`;
                  return (
                    <div
                      key={item.id}
                      className={`mb-free-item kind-${item.kind}${isSelected ? " is-selected" : ""}${isArrowSource ? " is-arrow-src" : ""}${item.locked ? " is-locked" : ""}`}
                      style={{
                        left: item.x, top: item.y, width: item.w, height: item.h,
                        zIndex: item.kind === "frame" ? 0 : item.z ?? 1,
                        background: item.kind === "sticky" || item.kind === "rect" || item.kind === "circle" ? item.color : undefined,
                        borderColor: item.kind === "frame" ? item.color : undefined,
                      }}
                      onMouseDown={(e) => {
                        if (e.button === 1 || e.button === 2 || spacePressed) return;
                        e.stopPropagation();
                        if (tool === "arrow") {
                          if (!arrowFromId) { setArrowFromId(item.id); }
                          else if (arrowFromId !== item.id) {
                            const fromId = arrowFromId;
                            updateBoard((b) => ({ ...b, connectors: [...b.connectors, { id: uid("cn"), fromId, toId: item.id, color: "#6366f1" }] }));
                            setArrowFromId(null); setTool("select");
                          }
                          return;
                        }
                        if (tool !== "select") return;
                        const nextSel = e.shiftKey
                          ? (isSelected ? selectedIds.filter((id) => id !== item.id) : [...selectedIds, item.id])
                          : (isSelected ? selectedIds : [item.id]);
                        setSelectedIds(nextSel);
                        const tag = (e.target as HTMLElement).tagName;
                        if (tag === "TEXTAREA" || tag === "INPUT" || tag === "BUTTON" || (e.target as HTMLElement).closest(".mb-kanban-cards")) return;
                        if (item.locked) return;
                        const movable = board.freeItems.filter((it) => nextSel.includes(it.id) && !it.locked).map((it) => ({ id: it.id, ox: it.x, oy: it.y }));
                        if (movable.length > 0) {
                          pendingSnapshotRef.current = storeRef.current;
                          didMutateRef.current = false;
                          dragRef.current = { mx: e.clientX, my: e.clientY, items: movable };
                        }
                      }}
                    >
                      {item.locked && <span className="mb-lock-badge" title={s.lockItem}><Lock size={11} /></span>}
                      {item.kind === "sticky" && (<textarea className={`mb-sticky-input ${textClasses}`} value={item.content} readOnly={Boolean(item.locked)} onChange={(e) => { const val = e.target.value; updateBoard((b) => ({ ...b, freeItems: b.freeItems.map((it) => (it.id === item.id ? { ...it, content: val } : it)) }), false); }} />)}
                      {item.kind === "text" && (<textarea className={`mb-text-input ${textClasses}`} value={item.content} readOnly={Boolean(item.locked)} onChange={(e) => { const val = e.target.value; updateBoard((b) => ({ ...b, freeItems: b.freeItems.map((it) => (it.id === item.id ? { ...it, content: val } : it)) }), false); }} />)}
                      {(item.kind === "rect" || item.kind === "circle") && (<textarea className="mb-shape-input" value={item.content} readOnly={Boolean(item.locked)} onChange={(e) => { const val = e.target.value; updateBoard((b) => ({ ...b, freeItems: b.freeItems.map((it) => (it.id === item.id ? { ...it, content: val } : it)) }), false); }} />)}
                      {item.kind === "frame" && (<input className="mb-frame-label" value={item.content} readOnly={Boolean(item.locked)} onChange={(e) => { const val = e.target.value; updateBoard((b) => ({ ...b, freeItems: b.freeItems.map((it) => (it.id === item.id ? { ...it, content: val } : it)) }), false); }} />)}
                      {item.kind === "image" && <img src={item.content} alt="" className="mb-item-img" draggable={false} />}
                      {item.kind === "link" && (() => {
                        const ytId = item.isYoutube ? extractYoutubeId(item.linkUrl || item.content) : null;
                        const isPlaying = Boolean(ytId && playingYtIds[item.id]);
                        return (
                          <div className="mb-link-card">
                            <div className="mb-link-thumb-wrap">
                              {isPlaying && ytId ? (
                                <>
                                  <iframe
                                    className="mb-yt-iframe"
                                    src={`https://www.youtube-nocookie.com/embed/${ytId}?autoplay=1&rel=0`}
                                    title={item.linkTitle || "YouTube"}
                                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                    allowFullScreen
                                    onMouseDown={(e) => e.stopPropagation()}
                                  />
                                  <button
                                    type="button"
                                    className="mb-link-open-btn"
                                    title={s.ytClosePlayer}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setPlayingYtIds((prev) => ({ ...prev, [item.id]: false }));
                                    }}
                                  >
                                    <X size={14} />
                                  </button>
                                </>
                              ) : (
                                <>
                                  {item.linkImage ? <img src={item.linkImage} alt="" className="mb-link-thumb" draggable={false} /> : <div className="mb-link-thumb-fallback"><Link2 size={24} /></div>}
                                  {ytId && (
                                    <button
                                      type="button"
                                      className="mb-yt-play-btn"
                                      title={s.ytPlayInline}
                                      onMouseDown={(e) => e.stopPropagation()}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setPlayingYtIds((prev) => ({ ...prev, [item.id]: true }));
                                      }}
                                    >
                                      <Play size={18} fill="currentColor" />
                                    </button>
                                  )}
                                  <button type="button" className="mb-link-open-btn" title={s.openLink} onClick={(e) => { e.stopPropagation(); void openExternalUrl(item.linkUrl || item.content); }}><ExternalLink size={14} /></button>
                                </>
                              )}
                            </div>
                            <div className="mb-link-body">
                              <div className="mb-link-site">
                                {item.isYoutube ? <span className="mb-yt-badge">▶</span> : item.linkFavicon ? <img src={item.linkFavicon} alt="" className="mb-link-favicon" /> : null}
                                <span>{item.linkSite || "Web"}</span>
                              </div>
                              <div className="mb-link-title">{item.loading ? s.loadingPreview : (item.linkTitle || item.content)}</div>
                            </div>
                          </div>
                        );
                      })()}
                      {item.kind === "swatch" && (
                        <div className="mb-swatch-card">
                          <div className="mb-swatch-head">
                            <input
                              type="text"
                              className="mb-swatch-title"
                              value={item.content}
                              readOnly={Boolean(item.locked)}
                              onMouseDown={(e) => e.stopPropagation()}
                              onChange={(e) => {
                                const val = e.target.value;
                                updateBoard((b) => ({ ...b, freeItems: b.freeItems.map((it) => (it.id === item.id ? { ...it, content: val } : it)) }), false);
                              }}
                            />
                            {!item.locked && (item.swatchColors ?? DEFAULT_SWATCH_COLORS).length < 8 && (
                              <button
                                type="button"
                                className="mb-swatch-add"
                                title={s.swatchAddColor}
                                onMouseDown={(e) => e.stopPropagation()}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const nextColor = "#" + Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, "0").toUpperCase();
                                  updateBoard((b) => ({
                                    ...b,
                                    freeItems: b.freeItems.map((it) =>
                                      it.id === item.id
                                        ? { ...it, swatchColors: [...(it.swatchColors ?? DEFAULT_SWATCH_COLORS), nextColor] }
                                        : it
                                    ),
                                  }));
                                }}
                              >
                                <Plus size={13} />
                              </button>
                            )}
                          </div>
                          <div className="mb-swatch-strip">
                            {(item.swatchColors ?? DEFAULT_SWATCH_COLORS).map((hex, ci) => {
                              const tag = `${item.id}:${ci}`;
                              return (
                                <div key={ci} className="mb-swatch-col" onMouseDown={(e) => e.stopPropagation()}>
                                  <div
                                    className="mb-swatch-chip"
                                    style={{ backgroundColor: hex }}
                                    title={hex.toUpperCase()}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      void navigator.clipboard?.writeText(hex.toUpperCase()).catch(() => {});
                                      setCopiedHex(tag);
                                      window.setTimeout(() => setCopiedHex((cur) => (cur === tag ? null : cur)), 1200);
                                    }}
                                  >
                                    {!item.locked && (item.swatchColors ?? DEFAULT_SWATCH_COLORS).length > 1 && (
                                      <button
                                        type="button"
                                        className="mb-swatch-del"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          updateBoard((b) => ({
                                            ...b,
                                            freeItems: b.freeItems.map((it) =>
                                              it.id === item.id
                                                ? { ...it, swatchColors: (it.swatchColors ?? DEFAULT_SWATCH_COLORS).filter((_, idx) => idx !== ci) }
                                                : it
                                            ),
                                          }));
                                        }}
                                      >
                                        ×
                                      </button>
                                    )}
                                  </div>
                                  <label className="mb-swatch-hex-label">
                                    <span>{copiedHex === tag ? s.swatchCopied : hex.toUpperCase()}</span>
                                    {!item.locked && (
                                      <input
                                        type="color"
                                        className="mb-swatch-picker"
                                        value={hex}
                                        onChange={(e) => {
                                          const nextHex = e.target.value;
                                          updateBoard((b) => ({
                                            ...b,
                                            freeItems: b.freeItems.map((it) =>
                                              it.id === item.id
                                                ? { ...it, swatchColors: (it.swatchColors ?? DEFAULT_SWATCH_COLORS).map((c, idx) => (idx === ci ? nextHex : c)) }
                                                : it
                                            ),
                                          }), false);
                                        }}
                                      />
                                    )}
                                  </label>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                      {item.kind === "kanban" && item.kanbanCols && (
                        <KanbanWidget
                          title={item.content}
                          columns={item.kanbanCols}
                          s={s}
                          onTitleChange={(title) => updateBoard((b) => ({ ...b, freeItems: b.freeItems.map((it) => (it.id === item.id ? { ...it, content: title } : it)) }), false)}
                          onColumnsChange={(kanbanCols) => updateBoard((b) => ({ ...b, freeItems: b.freeItems.map((it) => (it.id === item.id ? { ...it, kanbanCols } : it)) }))}
                        />
                      )}
                      {isSelected && !item.locked && (
                        <div className="mb-resize-handle" onMouseDown={(e) => { e.stopPropagation(); pendingSnapshotRef.current = storeRef.current; didMutateRef.current = false; resizeRef.current = { id: item.id, mx: e.clientX, my: e.clientY, ow: item.w, oh: item.h, ratio: item.w / Math.max(1, item.h) }; }} />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {showMinimap && (
              <MoodboardMinimap items={board.freeItems} pan={pan} zoom={zoom} viewportW={viewportRef.current?.clientWidth ?? 1000} viewportH={viewportRef.current?.clientHeight ?? 680} onJump={(nx, ny) => setPan({ x: nx, y: ny })} />
            )}

            <div className="mb-zoom">
              <button type="button" className={`mb-icon-btn${showMinimap ? " is-active" : ""}`} title={s.toggleMinimap} onClick={() => setShowMinimap((v) => !v)}><MapIcon size={14} /></button>
              <button type="button" className="mb-icon-btn" title={s.fitToScreen} onClick={handleFitToScreen}><Scan size={14} /></button>
              <button type="button" className="mb-icon-btn" onClick={() => setZoom((z) => Math.max(0.25, Number((z - 0.1).toFixed(2))))}><Minus size={14} /></button>
              <span className="mb-zoom-pct">{Math.round(zoom * 100)}%</span>
              <button type="button" className="mb-icon-btn" onClick={() => setZoom((z) => Math.min(3, Number((z + 0.1).toFixed(2))))}><Plus size={14} /></button>
              <button type="button" className="mb-icon-btn" title={s.toolResetView} onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }}><RotateCcw size={13} /></button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
