import { useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Folder,
  Home,
  LayoutGrid,
  Plus,
  Search,
  Star,
  Trash2,
} from "lucide-react";
import type { MoodboardStrings } from "../../i18n/moodboardI18n";
import type { BoardData, SpaceData, ViewMode } from "./moodboardTypes";

interface MoodboardSidebarProps {
  open: boolean;
  viewMode: ViewMode;
  activeBoardId: string;
  activeSpaceId: string;
  spaces: SpaceData[];
  boards: BoardData[];
  searchQuery: string;
  s: MoodboardStrings;
  onSearchChange: (q: string) => void;
  onGoHome: () => void;
  onOpenSpace: (spaceId: string) => void;
  onOpenBoard: (boardId: string) => void;
  onToggleStar: (boardId: string) => void;
  onCreateBoard: (spaceId: string) => void;
  onCreateSpace: () => void;
  onDeleteSpace: (spaceId: string) => void;
}

export function MoodboardSidebar({
  open,
  viewMode,
  activeBoardId,
  activeSpaceId,
  spaces,
  boards,
  searchQuery,
  s,
  onSearchChange,
  onGoHome,
  onOpenSpace,
  onOpenBoard,
  onToggleStar,
  onCreateBoard,
  onCreateSpace,
  onDeleteSpace,
}: MoodboardSidebarProps) {
  const [collapsedSpaces, setCollapsedSpaces] = useState<Record<string, boolean>>({});

  if (!open) return null;

  const q = searchQuery.trim().toLowerCase();
  const matchesQuery = (b: BoardData) => {
    if (!q) return true;
    if (b.name.toLowerCase().includes(q)) return true;
    return b.freeItems.some(
      (it) =>
        it.content.toLowerCase().includes(q) ||
        (it.linkTitle ?? "").toLowerCase().includes(q)
    );
  };

  const filteredBoards = boards.filter(matchesQuery);
  const starredBoards = filteredBoards.filter((b) => b.starred);

  return (
    <aside className="mb-sidebar">
      <div className="mb-sidebar-search">
        <Search size={13} className="mb-sidebar-search-ico" />
        <input
          type="text"
          className="mb-sidebar-search-input"
          placeholder={s.searchPlaceholder}
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
        />
      </div>

      <div className="mb-sidebar-nav">
        <button
          type="button"
          className={`mb-sidebar-item${viewMode === "home" ? " is-active" : ""}`}
          onClick={onGoHome}
        >
          <Home size={14} />
          <span>{s.home}</span>
        </button>

        {starredBoards.length > 0 && (
          <div className="mb-sidebar-section">
            <div className="mb-sidebar-section-head">
              <span>{s.starred}</span>
            </div>
            {starredBoards.map((b) => (
              <div
                key={b.id}
                className={`mb-sidebar-item${viewMode === "board" && activeBoardId === b.id ? " is-active" : ""}`}
                onClick={() => onOpenBoard(b.id)}
              >
                <Star size={13} className="mb-star-filled" />
                <span className="mb-sidebar-label">{b.name || s.defaultProject}</span>
              </div>
            ))}
          </div>
        )}

        <div className="mb-sidebar-section">
          <div className="mb-sidebar-section-head">
            <span>{s.spaces}</span>
            <button type="button" className="mb-sidebar-mini-btn" title={s.newSpace} onClick={onCreateSpace}>
              <Plus size={13} />
            </button>
          </div>

          {spaces.map((sp) => {
            const isCollapsed = Boolean(collapsedSpaces[sp.id]);
            const spBoards = filteredBoards.filter((b) => b.spaceId === sp.id);
            const isSpaceActive = viewMode === "space" && activeSpaceId === sp.id;
            return (
              <div key={sp.id} className="mb-space-group">
                <div className={`mb-sidebar-item mb-space-row${isSpaceActive ? " is-active" : ""}`}>
                  <button
                    type="button"
                    className="mb-sidebar-mini-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      setCollapsedSpaces((prev) => ({ ...prev, [sp.id]: !prev[sp.id] }));
                    }}
                  >
                    {isCollapsed ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
                  </button>
                  <button
                    type="button"
                    className="mb-space-open-btn"
                    onClick={() => onOpenSpace(sp.id)}
                  >
                    <Folder size={13} style={{ color: sp.color }} />
                    <span className="mb-sidebar-label">{sp.name}</span>
                  </button>
                  <button
                    type="button"
                    className="mb-sidebar-mini-btn mb-hover-only"
                    title={s.newBoard}
                    onClick={(e) => { e.stopPropagation(); onCreateBoard(sp.id); }}
                  >
                    <Plus size={12} />
                  </button>
                  {spaces.length > 1 && (
                    <button
                      type="button"
                      className="mb-sidebar-mini-btn mb-hover-only"
                      title={s.remove}
                      onClick={(e) => { e.stopPropagation(); onDeleteSpace(sp.id); }}
                    >
                      <Trash2 size={11} />
                    </button>
                  )}
                </div>

                {!isCollapsed && (
                  <div className="mb-space-children">
                    {spBoards.map((b) => (
                      <div
                        key={b.id}
                        className={`mb-sidebar-item mb-sidebar-board${viewMode === "board" && activeBoardId === b.id ? " is-active" : ""}`}
                        onClick={() => onOpenBoard(b.id)}
                      >
                        <LayoutGrid size={12} className="mb-board-ico" />
                        <span className="mb-sidebar-label">{b.name || s.defaultProject}</span>
                        <button
                          type="button"
                          className={`mb-sidebar-mini-btn${b.starred ? "" : " mb-hover-only"}`}
                          title={s.starBoard}
                          onClick={(e) => { e.stopPropagation(); onToggleStar(b.id); }}
                        >
                          <Star size={11} className={b.starred ? "mb-star-filled" : ""} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </aside>
  );
}
