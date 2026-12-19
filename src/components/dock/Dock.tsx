import { getTranslations } from "../../i18n/translations";
import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type DragEvent,
  type PointerEvent as ReactPointerEvent,
  type MouseEvent,
  type ReactNode,
} from "react";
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
  openStartMenuWindow,
  setDockHideDelayMs,
  setDockMenuOpen,
  setDockTriggerMode,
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

interface HoverPreviewState {
  itemId: string;
  centerX: number;
}

interface PinnedDockSnapshot {
  id: string;
  label: string;
  target: string;
  iconDataUrl: string | null;
}

interface DockCustomPrefs {
  customPinned: PinnedDockSnapshot[];
  unpinnedIds: string[];
  order: string[];
}

const DOCK_PREFS_KEY = "pavilion.dockPrefs.v1";

function loadDockCustomPrefs(): DockCustomPrefs {
  try {
    const raw = window.localStorage.getItem(DOCK_PREFS_KEY);
    if (!raw) return { customPinned: [], unpinnedIds: [], order: [] };
    const parsed = JSON.parse(raw) as Partial<DockCustomPrefs>;
    return {
      customPinned: Array.isArray(parsed.customPinned) ? parsed.customPinned : [],
      unpinnedIds: Array.isArray(parsed.unpinnedIds) ? parsed.unpinnedIds : [],
      order: Array.isArray(parsed.order) ? parsed.order : [],
    };
  } catch {
    return { customPinned: [], unpinnedIds: [], order: [] };
  }
}

function saveDockCustomPrefs(prefs: DockCustomPrefs): void {
  try {
    window.localStorage.setItem(DOCK_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore quota errors
  }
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

const MAG_TRANSFORMS: Record<number, string> = {
  0: "translateY(-8px) scale(1.32)",
  1: "translateY(-4px) scale(1.15)",
  2: "translateY(-1px) scale(1.05)",
};

function animClassFor(anim: ActiveAnim | null, id: string): string {
  if (!anim || anim.id !== id) return "";
  if (anim.kind === "minimize") return " is-minimizing";
  if (anim.kind === "restore") return " is-restoring";
  return " is-bouncing";
}

function getIconScreenCenter(el: HTMLElement) {
  const rect = el.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  return {
    iconX: Math.round((window.screenX + rect.left + rect.width / 2) * dpr),
    iconY: Math.round((window.screenY + rect.top + rect.height / 2) * dpr),
  };
}

interface DockTaskbarTileProps {
  item: TaskbarItem;
  idx: number;
  iconPx: number;
  animCls: string;
  magTransform: string | undefined;
  showTooltip: boolean;
  isDragOver: boolean;
  isFileHover: boolean;
  isDragging?: boolean;
  minimizedTag: string;
  onActivate: (e: MouseEvent<HTMLButtonElement>, item: TaskbarItem) => void;
  onHoverEnter: (idx: number, item: TaskbarItem, el: HTMLButtonElement) => void;
  onHoverLeave: () => void;
  onContext: (e: MouseEvent<HTMLButtonElement>, item: TaskbarItem) => void;
  onDragStart: (e: DragEvent<HTMLButtonElement>, item: TaskbarItem) => void;
  onDragOver: (e: DragEvent<HTMLButtonElement>, item: TaskbarItem) => void;
  onDragLeave: (item: TaskbarItem) => void;
  onDrop: (e: DragEvent<HTMLButtonElement>, item: TaskbarItem) => void;
  onDragEnd: () => void;
  onPointerDownReorder: (e: ReactPointerEvent<HTMLButtonElement>, item: TaskbarItem) => void;
}

const DockTaskbarTile = memo(function DockTaskbarTile({
  item,
  idx,
  iconPx,
  animCls,
  magTransform,
  showTooltip,
  isDragOver,
  isFileHover,
  isDragging,
  minimizedTag,
  onActivate,
  onHoverEnter,
  onHoverLeave,
  onContext,
  onDragStart: _onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
  onDragEnd,
  onPointerDownReorder,
}: DockTaskbarTileProps) {
  const iconStyle: CSSProperties = magTransform
    ? { display: "grid", placeItems: "center", transform: magTransform }
    : { display: "grid", placeItems: "center" };

  return (
    <button
      type="button"
      data-dock-id={item.id}
      className={`dock__item${animCls}${isDragOver ? " is-drag-over" : ""}${isFileHover ? " is-file-hover" : ""}${isDragging ? " is-dragging" : ""}`}
      aria-label={item.label}
      title=""
      onClick={(e) => onActivate(e, item)}
      onPointerDown={(e) => onPointerDownReorder(e, item)}
      onMouseEnter={(e) => onHoverEnter(idx, item, e.currentTarget)}
      onMouseLeave={onHoverLeave}
      onContextMenu={(e) => onContext(e, item)}
      onDragOver={(e) => onDragOver(e, item)}
      onDragLeave={() => onDragLeave(item)}
      onDrop={(e) => onDrop(e, item)}
      onDragEnd={onDragEnd}
    >
      <span className="dock__icon" style={iconStyle}>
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
      {showTooltip && (
        <span className="dock__tooltip" role="tooltip">
          {item.minimized ? `${item.label} (${minimizedTag})` : item.label}
        </span>
      )}
      {item.running && (
        <span
          className={`dock__running${item.minimized ? " is-minimized" : ""}`}
          aria-hidden="true"
        />
      )}
    </button>
  );
});

export function Dock() {
  const [anim, setAnim] = useState<ActiveAnim | null>(null);
  const [ctxMenu, setCtxMenu] = useState<ContextMenuState | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [hoverPreview, setHoverPreview] = useState<HoverPreviewState | null>(null);
  const [customPrefs, setCustomPrefs] = useState<DockCustomPrefs>(loadDockCustomPrefs);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [fileHoverId, setFileHoverId] = useState<string | null>(null);

  const timer = useRef<number | null>(null);
  const previewOpenTimer = useRef<number | null>(null);
  const previewCloseTimer = useRef<number | null>(null);
  const draggingIdRef = useRef<string | null>(null);
  const taskbarItemsRef = useRef<TaskbarItem[] | null>(null);
  const [pointerDraggingId, setPointerDraggingId] = useState<string | null>(null);
  const suppressClickRef = useRef(false);
  const fileDragTimer = useRef<number | null>(null);
  const fileDragTargetId = useRef<string | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const visible = useDockVisible();
  const [prefs] = usePavilionPrefs();
  const t = getTranslations(prefs.language);
  const iconPx = Math.max(28, Math.min(56, prefs.dockIconPx || (prefs.dockSize === "compact" ? 30 : prefs.dockSize === "large" ? 40 : 38)));
  const maxZoomPx = Math.max(iconPx, Math.min(80, prefs.dockMaxZoomPx || 56));
  const peakScale = Math.max(1.04, Math.min(1.75, maxZoomPx / iconPx));
  const dynMagTransforms = useMemo<Record<number, string>>(() => ({
    0: `translateY(-${Math.round((peakScale - 1) * 24)}px) scale(${peakScale.toFixed(2)})`,
    1: `translateY(-${Math.round((peakScale - 1) * 12)}px) scale(${(1 + (peakScale - 1) * 0.48).toFixed(2)})`,
    2: `translateY(-${Math.round((peakScale - 1) * 4)}px) scale(${(1 + (peakScale - 1) * 0.16).toFixed(2)})`,
  }), [peakScale]);

  useEffect(() => {
    setDockHideDelayMs(prefs.dockHideDelayMs ?? 420);
    setDockTriggerMode(prefs.dockTriggerMode ?? "hover");
  }, [prefs.dockHideDelayMs, prefs.dockTriggerMode]);
  const rawTaskbarItems = useTaskbarItems();
  const runningStatic = useRunningDockApps();

  const updateCustomPrefs = useCallback((updater: (prev: DockCustomPrefs) => DockCustomPrefs) => {
    setCustomPrefs((prev) => {
      const next = updater(prev);
      saveDockCustomPrefs(next);
      return next;
    });
  }, []);

  const taskbarItems = useMemo(() => {
    if (!rawTaskbarItems || rawTaskbarItems.length === 0) return rawTaskbarItems;
    const unpinnedSet = new Set(customPrefs.unpinnedIds);
    const customPinnedSet = new Set(customPrefs.customPinned.map((p) => p.id));

    const merged: TaskbarItem[] = [];
    const seen = new Set<string>();

    for (const item of rawTaskbarItems) {
      if (unpinnedSet.has(item.id) && !item.running) continue;
      seen.add(item.id);
      merged.push({
        ...item,
        pinned: (item.pinned && !unpinnedSet.has(item.id)) || customPinnedSet.has(item.id),
      });
    }

    for (const snap of customPrefs.customPinned) {
      if (seen.has(snap.id) || unpinnedSet.has(snap.id)) continue;
      seen.add(snap.id);
      merged.push({
        id: snap.id,
        label: snap.label,
        target: snap.target,
        iconDataUrl: snap.iconDataUrl,
        pinned: true,
        running: false,
        minimized: false,
        hwnd: null,
        windows: [],
      });
    }

    if (customPrefs.order.length > 0) {
      const orderMap = new Map(customPrefs.order.map((id, i) => [id, i]));
      merged.sort((a, b) => {
        const ia = orderMap.get(a.id);
        const ib = orderMap.get(b.id);
        if (ia !== undefined && ib !== undefined) return ia - ib;
        if (ia !== undefined) return -1;
        if (ib !== undefined) return 1;
        return 0;
      });
    }
    return merged;
  }, [rawTaskbarItems, customPrefs]);

  const previewItem = useMemo(() => {
    if (!hoverPreview || !taskbarItems) return null;
    const found = taskbarItems.find((it) => it.id === hoverPreview.itemId);
    if (!found || !found.running || !found.windows || found.windows.length === 0) return null;
    return found;
  }, [hoverPreview, taskbarItems]);

  useEffect(() => {
    return () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
      if (previewOpenTimer.current !== null) window.clearTimeout(previewOpenTimer.current);
      if (previewCloseTimer.current !== null) window.clearTimeout(previewCloseTimer.current);
      if (fileDragTimer.current !== null) window.clearTimeout(fileDragTimer.current);
    };
  }, []);

  useEffect(() => {
    setDockMenuOpen(ctxMenu !== null || previewItem !== null);
  }, [ctxMenu, previewItem]);

  useEffect(() => {
    if (!visible) {
      setHoverPreview(null);
      setHoverIdx(null);
    }
  }, [visible]);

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

  const triggerAnim = useCallback((id: string, kind: ItemAnimKind) => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    setAnim({ id, kind });
    timer.current = window.setTimeout(() => setAnim(null), 380);
  }, []);

  const clearPreviewTimers = useCallback(() => {
    if (previewOpenTimer.current !== null) {
      window.clearTimeout(previewOpenTimer.current);
      previewOpenTimer.current = null;
    }
    if (previewCloseTimer.current !== null) {
      window.clearTimeout(previewCloseTimer.current);
      previewCloseTimer.current = null;
    }
  }, []);

  const schedulePreviewClose = useCallback(() => {
    if (previewOpenTimer.current !== null) {
      window.clearTimeout(previewOpenTimer.current);
      previewOpenTimer.current = null;
    }
    if (previewCloseTimer.current !== null) window.clearTimeout(previewCloseTimer.current);
    previewCloseTimer.current = window.setTimeout(() => {
      setHoverPreview(null);
    }, 180);
  }, []);

  const handleTileHoverEnter = useCallback(
    (idx: number, item: TaskbarItem, el: HTMLButtonElement) => {
      setHoverIdx(idx);
      if (ctxMenu !== null || draggingIdRef.current !== null) return;
      if (previewCloseTimer.current !== null) {
        window.clearTimeout(previewCloseTimer.current);
        previewCloseTimer.current = null;
      }
      if (!item.running || !item.windows || item.windows.length === 0) {
        if (previewOpenTimer.current !== null) {
          window.clearTimeout(previewOpenTimer.current);
          previewOpenTimer.current = null;
        }
        setHoverPreview(null);
        return;
      }
      const cRect = containerRef.current?.getBoundingClientRect();
      const elRect = el.getBoundingClientRect();
      const centerX = cRect ? elRect.left - cRect.left + elRect.width / 2 : elRect.left + elRect.width / 2;

      if (previewOpenTimer.current !== null) window.clearTimeout(previewOpenTimer.current);
      previewOpenTimer.current = window.setTimeout(() => {
        setHoverPreview({ itemId: item.id, centerX });
      }, hoverPreview ? 60 : 260);
    },
    [ctxMenu, hoverPreview],
  );

  const handleTaskbarClick = useCallback(
    (event: MouseEvent<HTMLButtonElement>, item: TaskbarItem) => {
      setCtxMenu(null);
      setHoverPreview(null);
      const { iconX, iconY } = getIconScreenCenter(event.currentTarget);
      void activateTaskbarItem(item.target, item.hwnd, iconX, iconY).then((action) => {
        if (action === "minimized") triggerAnim(item.id, "minimize");
        else if (action === "restored") triggerAnim(item.id, "restore");
        else triggerAnim(item.id, "bounce");
      });
    },
    [triggerAnim],
  );

  const handleContextMenu = useCallback(
    (event: MouseEvent<HTMLButtonElement>, item: TaskbarItem) => {
      event.preventDefault();
      event.stopPropagation();
      clearPreviewTimers();
      setHoverPreview(null);
      const { iconX, iconY } = getIconScreenCenter(event.currentTarget);
      setCtxMenu({ item, iconX, iconY });
    },
    [clearPreviewTimers],
  );

  const handleTogglePin = useCallback(
    (item: TaskbarItem) => {
      updateCustomPrefs((prev) => {
        if (item.pinned) {
          return {
            ...prev,
            customPinned: prev.customPinned.filter((p) => p.id !== item.id),
            unpinnedIds: prev.unpinnedIds.includes(item.id)
              ? prev.unpinnedIds
              : [...prev.unpinnedIds, item.id],
          };
        }
        const snap: PinnedDockSnapshot = {
          id: item.id,
          label: item.label,
          target: item.target,
          iconDataUrl: item.iconDataUrl,
        };
        return {
          ...prev,
          customPinned: [...prev.customPinned.filter((p) => p.id !== item.id), snap],
          unpinnedIds: prev.unpinnedIds.filter((id) => id !== item.id),
        };
      });
    },
    [updateCustomPrefs],
  );

  const handleDragStart = useCallback(
    (e: DragEvent<HTMLButtonElement>, item: TaskbarItem) => {
      draggingIdRef.current = item.id;
      setHoverPreview(null);
      setCtxMenu(null);
      e.dataTransfer.effectAllowed = "move";
      try {
        e.dataTransfer.setData("application/x-pavilion-dock-id", item.id);
      } catch {
        // ignore
      }
    },
    [],
  );

  const handleDragOver = useCallback(
    (e: DragEvent<HTMLButtonElement>, item: TaskbarItem) => {
      e.preventDefault();
      const dragId = draggingIdRef.current;
      if (dragId) {
        if (dragId !== item.id) setDragOverId(item.id);
        e.dataTransfer.dropEffect = "move";
        return;
      }
      // External file/content drag hover -> raise target app window after 450ms
      if (item.running && item.hwnd !== null) {
        e.dataTransfer.dropEffect = "copy";
        if (fileDragTargetId.current !== item.id) {
          fileDragTargetId.current = item.id;
          setFileHoverId(item.id);
          if (fileDragTimer.current !== null) window.clearTimeout(fileDragTimer.current);
          const target = item.target;
          const hwnd = item.hwnd;
          fileDragTimer.current = window.setTimeout(() => {
            void activateTaskbarItem(target, hwnd);
            triggerAnim(item.id, "restore");
          }, 450);
        }
      }
    },
    [triggerAnim],
  );

  const handleDragLeave = useCallback((item: TaskbarItem) => {
    setDragOverId((prev) => (prev === item.id ? null : prev));
    if (fileDragTargetId.current === item.id) {
      fileDragTargetId.current = null;
      setFileHoverId(null);
      if (fileDragTimer.current !== null) {
        window.clearTimeout(fileDragTimer.current);
        fileDragTimer.current = null;
      }
    }
  }, []);

  const handleDrop = useCallback(
    (e: DragEvent<HTMLButtonElement>, targetItem: TaskbarItem) => {
      e.preventDefault();
      const sourceId = draggingIdRef.current;
      draggingIdRef.current = null;
      setDragOverId(null);
      fileDragTargetId.current = null;
      setFileHoverId(null);
      if (fileDragTimer.current !== null) {
        window.clearTimeout(fileDragTimer.current);
        fileDragTimer.current = null;
      }

      if (!sourceId || sourceId === targetItem.id || !taskbarItems) return;
      const ids = taskbarItems.map((it) => it.id);
      const fromIdx = ids.indexOf(sourceId);
      const toIdx = ids.indexOf(targetItem.id);
      if (fromIdx === -1 || toIdx === -1) return;
      ids.splice(fromIdx, 1);
      ids.splice(toIdx, 0, sourceId);
      updateCustomPrefs((prev) => ({ ...prev, order: ids }));
    },
    [taskbarItems, updateCustomPrefs],
  );

  const handleDragEnd = useCallback(() => {
    draggingIdRef.current = null;
    setDragOverId(null);
    fileDragTargetId.current = null;
    setFileHoverId(null);
    if (fileDragTimer.current !== null) {
      window.clearTimeout(fileDragTimer.current);
      fileDragTimer.current = null;
    }
  }, []);

  const handlePointerDownReorder = useCallback(
    (e: ReactPointerEvent<HTMLButtonElement>, item: TaskbarItem) => {
      if (e.button !== 0) return;
      const startX = e.clientX;
      const sourceId = item.id;
      let active = false;

      const onMove = (ev: globalThis.PointerEvent) => {
        if (!active) {
          if (Math.abs(ev.clientX - startX) < 6) return;
          active = true;
          draggingIdRef.current = sourceId;
          suppressClickRef.current = true;
          setPointerDraggingId(sourceId);
          setCtxMenu(null);
          setHoverIdx(null);
        }
        const el = document.elementFromPoint(ev.clientX, ev.clientY);
        const targetBtn = el?.closest?.("[data-dock-id]") as HTMLElement | null;
        const targetId = targetBtn?.dataset?.dockId;
        const currentItems = taskbarItemsRef.current;
        if (!targetId || targetId === sourceId || !currentItems) return;
        const ids = currentItems.map((it) => it.id);
        const fromIdx = ids.indexOf(sourceId);
        const toIdx = ids.indexOf(targetId);
        if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return;
        ids.splice(fromIdx, 1);
        ids.splice(toIdx, 0, sourceId);
        updateCustomPrefs((prev) => ({ ...prev, order: ids }));
      };

      const onUp = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
        draggingIdRef.current = null;
        setPointerDraggingId(null);
        setDragOverId(null);
        if (active) {
          window.setTimeout(() => {
            suppressClickRef.current = false;
          }, 80);
        }
      };

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
    },
    [updateCustomPrefs],
  );

  taskbarItemsRef.current = taskbarItems;

  const magEnabled = prefs.dockMagnification && !prefs.reduceMotion && hoverIdx !== null && ctxMenu === null && !draggingIdRef.current;
  const dockClass = `dock${visible ? "" : " is-hidden"}`;

  if (taskbarItems && taskbarItems.length > 0) {
    return (
      <div className="dock-container" ref={containerRef}>
        {previewItem && hoverPreview && !ctxMenu && (
          <div
            className="dock-preview"
            style={{ left: hoverPreview.centerX }}
            onMouseEnter={() => {
              if (previewCloseTimer.current !== null) {
                window.clearTimeout(previewCloseTimer.current);
                previewCloseTimer.current = null;
              }
            }}
            onMouseLeave={schedulePreviewClose}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="dock-preview__head">
              {previewItem.iconDataUrl && (
                <img src={previewItem.iconDataUrl} alt="" className="dock-preview__icon" />
              )}
              <span className="dock-preview__app">{previewItem.label}</span>
              <span className="dock-preview__count">{previewItem.windows.length}</span>
            </div>
            <div className="dock-preview__list">
              {previewItem.windows.map((w) => (
                <div key={w.hwnd} className="dock-preview__row">
                  <button
                    type="button"
                    className="dock-preview__btn"
                    title={w.title}
                    onClick={() => {
                      setHoverPreview(null);
                      void activateTaskbarItem(previewItem.target, w.hwnd);
                    }}
                  >
                    <span className="dock-preview__title">{w.title}</span>
                    {w.minimized && <span className="dock-preview__badge">{t.dockMinimized}</span>}
                  </button>
                  <button
                    type="button"
                    className="dock-preview__close"
                    aria-label={t.dockClose}
                    title={t.dockClose}
                    onClick={() => {
                      closeWindow(w.hwnd);
                      if (previewItem.windows.length <= 1) setHoverPreview(null);
                    }}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {ctxMenu && (
          <div className="dock-context" onClick={(e) => e.stopPropagation()}>
            <span className="dock-context__title">{ctxMenu.item.label}</span>
            {ctxMenu.item.windows && ctxMenu.item.windows.length > 1 && (
              <div className="dock-context__wins">
                <span className="dock-context__sub">{t.dockWindows} ({ctxMenu.item.windows.length})</span>
                {ctxMenu.item.windows.map((w) => (
                  <div key={w.hwnd} className="dock-context__win-row">
                    <button
                      type="button"
                      className="dock-context__btn dock-context__win-btn"
                      title={w.title}
                      onClick={() => {
                        const { item, iconX, iconY } = ctxMenu;
                        setCtxMenu(null);
                        void activateTaskbarItem(item.target, w.hwnd, iconX, iconY);
                      }}
                    >
                      {w.title}
                    </button>
                    <button
                      type="button"
                      className="dock-context__win-close"
                      aria-label={t.dockClose}
                      title={t.dockClose}
                      onClick={() => {
                        setCtxMenu(null);
                        closeWindow(w.hwnd);
                      }}
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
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
            <button
              type="button"
              className="dock-context__btn"
              onClick={() => {
                const item = ctxMenu.item;
                setCtxMenu(null);
                handleTogglePin(item);
              }}
            >
              {ctxMenu.item.pinned ? t.dockUnpin : t.dockPin}
            </button>
          </div>
        )}

        <nav
          className={dockClass}
          aria-label="Dock"
          aria-hidden={!visible}
          onMouseLeave={() => {
            setHoverIdx(null);
            schedulePreviewClose();
          }}
        >
          <button
            type="button"
            className={`dock__item${animClassFor(anim, "start-menu")}`}
            aria-label={t.startMenuTitle}
            title=""
            onClick={() => {
              setCtxMenu(null);
              triggerAnim("start-menu", "bounce");
              void openStartMenuWindow();
            }}
          >
            <span className="dock__icon">
              <svg viewBox="0 0 40 40" width="100%" height="100%" aria-hidden="true">
                <defs>
                  <linearGradient id="pav-start-grad" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#3b82f6" />
                    <stop offset="55%" stopColor="#6366f1" />
                    <stop offset="100%" stopColor="#8b5cf6" />
                  </linearGradient>
                </defs>
                <rect x="1" y="1" width="38" height="38" rx="10" fill="url(#pav-start-grad)" />
                <rect x="10" y="10" width="8.5" height="8.5" rx="2.5" fill="rgba(255,255,255,0.96)" />
                <rect x="21.5" y="10" width="8.5" height="8.5" rx="2.5" fill="rgba(255,255,255,0.82)" />
                <rect x="10" y="21.5" width="8.5" height="8.5" rx="2.5" fill="rgba(255,255,255,0.82)" />
                <rect x="21.5" y="21.5" width="8.5" height="8.5" rx="2.5" fill="rgba(255,255,255,0.96)" />
              </svg>
            </span>
            {!ctxMenu && (
              <span className="dock__tooltip" role="tooltip">
                {t.startMenuTitle}
              </span>
            )}
          </button>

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

          {taskbarItems.map((item, idx) => {
            const dist = magEnabled && hoverIdx !== null ? Math.abs(hoverIdx - idx) : 99;
            const isPreviewed = previewItem?.id === item.id;
            return (
              <DockTaskbarTile
                key={item.id}
                item={item}
                idx={idx}
                iconPx={iconPx}
                animCls={animClassFor(anim, item.id)}
                magTransform={dist <= 2 ? dynMagTransforms[dist] : undefined}
                showTooltip={ctxMenu === null && !isPreviewed}
                isDragOver={dragOverId === item.id}
                isFileHover={fileHoverId === item.id}
                minimizedTag={t.dockMinimizedTag}
                onActivate={handleTaskbarClick}
                onHoverEnter={handleTileHoverEnter}
                onHoverLeave={schedulePreviewClose}
                onContext={handleContextMenu}
                onDragStart={handleDragStart}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                onDragEnd={handleDragEnd}
                isDragging={pointerDraggingId === item.id}
                onPointerDownReorder={handlePointerDownReorder}
              />
            );
          })}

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
                {t.recycleBin}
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
