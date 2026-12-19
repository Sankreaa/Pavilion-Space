import React from "react";
import {
  Folder,
  GitBranch,
  Kanban,
  LayoutGrid,
  Plus,
  Search,
  Star,
  Bookmark,
  StickyNote,
  Trash2,
} from "lucide-react";
import type { MoodboardStrings } from "../../i18n/moodboardI18n";
import {
  formatRelativeTime,
  type BoardData,
  type CustomTemplate,
  type SpaceData,
  type TemplateKind,
} from "./moodboardTypes";

interface MoodboardHomeProps {
  mode: "home" | "space";
  space: SpaceData | null;
  spaces: SpaceData[];
  boards: BoardData[];
  customTemplates: CustomTemplate[];
  searchQuery: string;
  s: MoodboardStrings;
  onSearchChange: (q: string) => void;
  onCreateFromTemplate: (tpl: TemplateKind, spaceId: string) => void;
  onCreateFromCustomTemplate: (tpl: CustomTemplate, spaceId: string) => void;
  onDeleteCustomTemplate: (tplId: string) => void;
  onOpenBoard: (boardId: string) => void;
  onToggleStar: (boardId: string) => void;
  onUpdateSpace: (spaceId: string, patch: Partial<SpaceData>) => void;
}

export function MoodboardHome({
  mode,
  space,
  spaces,
  boards,
  customTemplates,
  searchQuery,
  s,
  onSearchChange,
  onCreateFromTemplate,
  onCreateFromCustomTemplate,
  onDeleteCustomTemplate,
  onOpenBoard,
  onToggleStar,
  onUpdateSpace,
}: MoodboardHomeProps) {
  const q = searchQuery.trim().toLowerCase();
  const targetSpaceId = space?.id ?? spaces[0]?.id ?? "space_default";

  const scopedBoards = (mode === "space" && space ? boards.filter((b) => b.spaceId === space.id) : boards)
    .filter((b) => {
      if (!q) return true;
      if (b.name.toLowerCase().includes(q)) return true;
      return b.freeItems.some(
        (it) => it.content.toLowerCase().includes(q) || (it.linkTitle ?? "").toLowerCase().includes(q)
      );
    })
    .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));

  const spaceName = (sid: string) => spaces.find((sp) => sp.id === sid)?.name ?? s.defaultSpace;
  const spaceColor = (sid: string) => spaces.find((sp) => sp.id === sid)?.color ?? "#2563eb";

  const templates: { kind: TemplateKind; label: string; icon: React.ReactNode; tint: string }[] = [
    { kind: "blank", label: s.tplBlank, icon: <Plus size={22} />, tint: "#2563eb" },
    { kind: "kanban", label: s.tplKanban, icon: <Kanban size={22} />, tint: "#f59e0b" },
    { kind: "flowchart", label: s.tplFlowchart, icon: <GitBranch size={22} />, tint: "#10b981" },
    { kind: "personas", label: s.tplPersonas, icon: <StickyNote size={22} />, tint: "#ec4899" },
  ];

  return (
    <div className="mb-hub">
      <div className="mb-hub-inner">
        {mode === "space" && space ? (
          <div className="mb-space-hero">
            <div className="mb-space-hero-top">
              <span className="mb-space-hero-ico" style={{ backgroundColor: space.color }}>
                <Folder size={18} color="#ffffff" />
              </span>
              <input
                type="text"
                className="mb-space-title-input"
                value={space.name}
                onChange={(e) => onUpdateSpace(space.id, { name: e.target.value })}
              />
              <button
                type="button"
                className="mb-pill-btn mb-pill-btn--primary"
                onClick={() => onCreateFromTemplate("blank", space.id)}
              >
                <Plus size={14} />
                <span>{s.newBoard}</span>
              </button>
            </div>
            <textarea
              className="mb-space-desc-input"
              rows={2}
              placeholder={s.spaceDescPlaceholder}
              value={space.description}
              onChange={(e) => onUpdateSpace(space.id, { description: e.target.value })}
            />
          </div>
        ) : (
          <div className="mb-hub-hero">
            <div className="mb-hub-search">
              <Search size={15} className="mb-sidebar-search-ico" />
              <input
                type="text"
                className="mb-hub-search-input"
                placeholder={s.searchPlaceholder}
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
              />
            </div>
          </div>
        )}

        <section className="mb-hub-section">
          <h2 className="mb-hub-heading">{s.startSomethingNew}</h2>
          <div className="mb-tpl-grid">
            {templates.map((t) => (
              <button
                key={t.kind}
                type="button"
                className="mb-tpl-card"
                onClick={() => onCreateFromTemplate(t.kind, targetSpaceId)}
              >
                <div className="mb-tpl-thumb" style={{ color: t.tint }}>
                  {t.icon}
                </div>
                <span className="mb-tpl-label">{t.label}</span>
              </button>
            ))}
          </div>
        </section>

        {customTemplates.length > 0 && (
          <section className="mb-hub-section">
            <h2 className="mb-hub-heading">{s.myTemplates}</h2>
            <div className="mb-tpl-grid">
              {customTemplates.map((ct) => (
                <div key={ct.id} className="mb-tpl-card mb-tpl-card--custom">
                  <button
                    type="button"
                    className="mb-tpl-card-main"
                    onClick={() => onCreateFromCustomTemplate(ct, targetSpaceId)}
                  >
                    <span className="mb-tpl-ico" style={{ backgroundColor: "rgba(139, 92, 246, 0.14)", color: "#8b5cf6" }}>
                      <Bookmark size={20} />
                    </span>
                    <span className="mb-tpl-label">{ct.name}</span>
                  </button>
                  <button
                    type="button"
                    className="mb-tpl-del"
                    title={s.deleteTemplate}
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteCustomTemplate(ct.id);
                    }}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="mb-hub-section">
          <h2 className="mb-hub-heading">
            {mode === "space" ? s.boardsInSpace : s.jumpBackRecents}
          </h2>
          {scopedBoards.length === 0 ? (
            <div className="mb-hub-empty">{s.noBoardsMatch}</div>
          ) : (
            <div className="mb-recent-table">
              <div className="mb-recent-head">
                <span>{s.colName}</span>
                <span>{s.colSpace}</span>
                <span>{s.colUpdated}</span>
                <span />
              </div>
              {scopedBoards.map((b) => (
                <div key={b.id} className="mb-recent-row" onClick={() => onOpenBoard(b.id)}>
                  <div className="mb-recent-name">
                    <LayoutGrid size={14} className="mb-board-ico" />
                    <span>{b.name || s.defaultProject}</span>
                  </div>
                  <div className="mb-recent-space">
                    <span className="mb-space-dot" style={{ backgroundColor: spaceColor(b.spaceId) }} />
                    <span>{spaceName(b.spaceId)}</span>
                  </div>
                  <div className="mb-recent-time">{formatRelativeTime(b.updatedAt, s.justNow)}</div>
                  <button
                    type="button"
                    className="mb-sidebar-mini-btn"
                    title={s.starBoard}
                    onClick={(e) => { e.stopPropagation(); onToggleStar(b.id); }}
                  >
                    <Star size={13} className={b.starred ? "mb-star-filled" : ""} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
