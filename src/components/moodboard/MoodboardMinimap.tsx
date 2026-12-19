import React from "react";
import type { FreeItem } from "./moodboardTypes";

interface MoodboardMinimapProps {
  items: FreeItem[];
  pan: { x: number; y: number };
  zoom: number;
  viewportW: number;
  viewportH: number;
  onJump: (panX: number, panY: number) => void;
}

export function MoodboardMinimap({
  items,
  pan,
  zoom,
  viewportW,
  viewportH,
  onJump,
}: MoodboardMinimapProps) {
  const MW = 176;
  const MH = 114;

  const vw = viewportW / zoom;
  const vh = viewportH / zoom;
  const vx = -pan.x / zoom;
  const vy = -pan.y / zoom;

  let minX = vx;
  let minY = vy;
  let maxX = vx + vw;
  let maxY = vy + vh;
  for (const it of items) {
    if (it.x < minX) minX = it.x;
    if (it.y < minY) minY = it.y;
    if (it.x + it.w > maxX) maxX = it.x + it.w;
    if (it.y + it.h > maxY) maxY = it.y + it.h;
  }
  const pad = 160;
  minX -= pad;
  minY -= pad;
  maxX += pad;
  maxY += pad;
  const worldW = Math.max(400, maxX - minX);
  const worldH = Math.max(300, maxY - minY);
  const scale = Math.min(MW / worldW, MH / worldH);
  const offX = (MW - worldW * scale) / 2;
  const offY = (MH - worldH * scale) / 2;

  const jumpAt = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const wx = (mx - offX) / scale + minX;
    const wy = (my - offY) / scale + minY;
    onJump(Math.round(viewportW / 2 - wx * zoom), Math.round(viewportH / 2 - wy * zoom));
  };

  return (
    <div
      className="mb-minimap"
      style={{ width: MW, height: MH }}
      onMouseDown={(e) => {
        e.stopPropagation();
        jumpAt(e);
      }}
      onMouseMove={(e) => {
        if (e.buttons === 1) {
          e.stopPropagation();
          jumpAt(e);
        }
      }}
    >
      {items.map((it) => (
        <div
          key={it.id}
          className="mb-minimap-item"
          style={{
            left: offX + (it.x - minX) * scale,
            top: offY + (it.y - minY) * scale,
            width: Math.max(3, it.w * scale),
            height: Math.max(3, it.h * scale),
            backgroundColor:
              it.kind === "sticky"
                ? it.color ?? "#fef08a"
                : it.kind === "frame"
                  ? "rgba(59,130,246,0.28)"
                  : "var(--pavilion-accent, #2563eb)",
          }}
        />
      ))}
      <div
        className="mb-minimap-vp"
        style={{
          left: offX + (vx - minX) * scale,
          top: offY + (vy - minY) * scale,
          width: Math.max(10, vw * scale),
          height: Math.max(8, vh * scale),
        }}
      />
    </div>
  );
}
