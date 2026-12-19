import { useState } from "react";
import { Plus, X } from "lucide-react";
import type { MoodboardStrings } from "../../i18n/moodboardI18n";
import { TAG_PRESETS, uid, type KanbanColumn } from "./moodboardTypes";

interface KanbanWidgetProps {
  title: string;
  columns: KanbanColumn[];
  s: MoodboardStrings;
  onTitleChange: (title: string) => void;
  onColumnsChange: (cols: KanbanColumn[]) => void;
}

export function KanbanWidget({ title, columns, s, onTitleChange, onColumnsChange }: KanbanWidgetProps) {
  const [dragInfo, setDragInfo] = useState<{ fromCol: string; cardId: string } | null>(null);
  const [addingColId, setAddingColId] = useState<string | null>(null);
  const [cardDraft, setCardDraft] = useState("");
  const [tagIdx, setTagIdx] = useState(0);

  const commitCard = (colId: string) => {
    const t = cardDraft.trim();
    if (t) {
      const preset = TAG_PRESETS[tagIdx % TAG_PRESETS.length];
      onColumnsChange(
        columns.map((c) =>
          c.id === colId
            ? { ...c, cards: [...c.cards, { id: uid("kc"), title: t, tag: preset.label, tagColor: preset.color }] }
            : c
        )
      );
    }
    setCardDraft("");
    setAddingColId(null);
  };

  const moveCard = (toColId: string) => {
    if (!dragInfo || dragInfo.fromCol === toColId) return;
    const srcCol = columns.find((c) => c.id === dragInfo.fromCol);
    const card = srcCol?.cards.find((cd) => cd.id === dragInfo.cardId);
    if (!card) return;
    onColumnsChange(
      columns.map((c) => {
        if (c.id === dragInfo.fromCol) return { ...c, cards: c.cards.filter((cd) => cd.id !== card.id) };
        if (c.id === toColId) return { ...c, cards: [...c.cards, card] };
        return c;
      })
    );
    setDragInfo(null);
  };

  return (
    <div className="mb-kanban">
      <div className="mb-kanban-head">
        <input
          className="mb-kanban-title"
          value={title}
          onChange={(e) => onTitleChange(e.target.value)}
          onMouseDown={(e) => e.stopPropagation()}
        />
        <button
          type="button"
          className="mb-kanban-add-col"
          onMouseDown={(e) => e.stopPropagation()}
          onClick={() =>
            onColumnsChange([
              ...columns,
              { id: uid("kcol"), title: "Column", accent: "#6366f1", cards: [] },
            ])
          }
        >
          <Plus size={12} />
          <span>{s.addColumn.replace(/^\+\s*/, "")}</span>
        </button>
      </div>
      <div className="mb-kanban-cols">
        {columns.map((col) => (
          <div
            key={col.id}
            className="mb-kanban-col"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              moveCard(col.id);
            }}
          >
            <div className="mb-kanban-col-head">
              <span className="mb-kanban-col-dot" style={{ backgroundColor: col.accent }} />
              <input
                className="mb-kanban-col-name"
                value={col.title}
                onMouseDown={(e) => e.stopPropagation()}
                onChange={(e) =>
                  onColumnsChange(columns.map((c) => (c.id === col.id ? { ...c, title: e.target.value } : c)))
                }
              />
              <span className="mb-kanban-col-count">{col.cards.length}</span>
              {columns.length > 1 && (
                <button
                  type="button"
                  className="mb-kanban-icon-btn"
                  onMouseDown={(e) => e.stopPropagation()}
                  onClick={() => onColumnsChange(columns.filter((c) => c.id !== col.id))}
                >
                  <X size={11} />
                </button>
              )}
            </div>
            <div className="mb-kanban-cards">
              {col.cards.map((card) => (
                <div
                  key={card.id}
                  className="mb-kanban-card"
                  draggable
                  onMouseDown={(e) => e.stopPropagation()}
                  onDragStart={() => setDragInfo({ fromCol: col.id, cardId: card.id })}
                >
                  <div className="mb-kanban-card-top">
                    <span className="mb-kanban-card-title">{card.title}</span>
                    <button
                      type="button"
                      className="mb-kanban-icon-btn"
                      onClick={() =>
                        onColumnsChange(
                          columns.map((c) =>
                            c.id === col.id ? { ...c, cards: c.cards.filter((cd) => cd.id !== card.id) } : c
                          )
                        )
                      }
                    >
                      <X size={11} />
                    </button>
                  </div>
                  <div className="mb-kanban-card-tags">
                    <button
                      type="button"
                      className="mb-kanban-tag"
                      style={{ backgroundColor: card.tagColor }}
                      onClick={() => {
                        const cur = TAG_PRESETS.findIndex((p) => p.label === card.tag);
                        const next = TAG_PRESETS[(cur + 1) % TAG_PRESETS.length];
                        onColumnsChange(
                          columns.map((c) =>
                            c.id === col.id
                              ? {
                                  ...c,
                                  cards: c.cards.map((cd) =>
                                    cd.id === card.id ? { ...cd, tag: next.label, tagColor: next.color } : cd
                                  ),
                                }
                              : c
                          )
                        );
                      }}
                    >
                      {card.tag}
                    </button>
                  </div>
                </div>
              ))}
              {addingColId === col.id ? (
                <div className="mb-kanban-card-form" onMouseDown={(e) => e.stopPropagation()}>
                  <input
                    autoFocus
                    className="mb-kanban-card-input"
                    placeholder={s.cardTitlePlaceholder}
                    value={cardDraft}
                    onChange={(e) => setCardDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") commitCard(col.id);
                      if (e.key === "Escape") setAddingColId(null);
                    }}
                  />
                  <div className="mb-kanban-form-row">
                    <div className="mb-kanban-tag-picker">
                      {TAG_PRESETS.map((p, idx) => (
                        <button
                          key={p.label}
                          type="button"
                          className={`mb-kanban-tag${tagIdx === idx ? " is-active" : ""}`}
                          style={{ backgroundColor: p.color }}
                          onClick={() => setTagIdx(idx)}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                    <button type="button" className="mb-kanban-save-btn" onClick={() => commitCard(col.id)}>
                      <Plus size={12} />
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  className="mb-kanban-add-card"
                  onMouseDown={(e) => e.stopPropagation()}
                  onClick={() => { setAddingColId(col.id); setCardDraft(""); }}
                >
                  {s.addCard}
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
