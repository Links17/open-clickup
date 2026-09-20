"use client";

import { cn } from "@/lib/utils";

/** Drag the pane edge to change width. `edge="right"` grows when dragged right. */
export function WidthDragEdge({
  width,
  onWidth,
  edge,
  title,
}: {
  width: number;
  onWidth: (next: number) => void;
  edge: "left" | "right";
  title?: string;
}) {
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      title={title}
      onPointerDown={(e) => {
        e.preventDefault();
        const startX = e.clientX;
        const startW = width;
        const target = e.currentTarget;
        target.setPointerCapture(e.pointerId);
        function move(ev: PointerEvent) {
          const dx = ev.clientX - startX;
          onWidth(edge === "right" ? startW + dx : startW - dx);
        }
        function up(ev: PointerEvent) {
          target.releasePointerCapture(ev.pointerId);
          window.removeEventListener("pointermove", move);
          window.removeEventListener("pointerup", up);
        }
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", up);
      }}
      className={cn(
        "absolute top-0 z-20 h-full w-1.5 cursor-ew-resize touch-none hover:bg-cu-purple/35",
        edge === "right" ? "right-0" : "left-0",
      )}
    />
  );
}
