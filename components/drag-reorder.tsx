"use client";

// Shared pointer-events drag-and-drop for builder/editor lists.
//
// Why pointer events instead of HTML5 draggable: HTML5 drag never fires
// on touch screens, so the old course ordering was mouse-only. Pointer
// events unify mouse + touch + pen. The drag starts ONLY from a handle
// (touch-action: none on the handle), so the page still scrolls normally
// from everywhere else on a phone, and text inputs in a row stay usable.
//
// Contract: rows carry `data-dnd-<attr>="<id>"`; an optional container
// element carries `data-dnd-<attr>-container="<containerId>"` for drops
// on empty space (e.g. an empty section). During the drag, onMove fires
// with the row under the pointer and whether the pointer is in its top
// half — the caller reorders live (optimistic UI). onMove may return a
// new drag id when identity is index-based. onEnd(cancelled) fires once:
// cancelled=true on Escape / pointercancel, so the caller can roll back
// to the pre-drag snapshot; otherwise the caller persists the new order
// and rolls back itself if the save fails.

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

export type DragMoveTarget = {
  /** Row id under the pointer, or null for empty container space. */
  targetId: string | null;
  /** Container id when targetId is null (or the row's container). */
  containerId: string | null;
  /** Pointer is in the top half of the target row. */
  before: boolean;
};

type DragSession = {
  dragId: string;
  attr: string;
  pointerId: number;
  onMove: (dragId: string, target: DragMoveTarget) => string | void;
  onEnd: (dragId: string, cancelled: boolean) => void;
};

export function usePointerDrag() {
  const sessionRef = useRef<DragSession | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const finish = useCallback((cancelled: boolean) => {
    const session = sessionRef.current;
    if (!session) return;
    sessionRef.current = null;
    setDraggingId(null);
    session.onEnd(session.dragId, cancelled);
  }, []);

  useEffect(() => {
    const onPointerMove = (event: PointerEvent) => {
      const session = sessionRef.current;
      if (!session || event.pointerId !== session.pointerId) return;
      event.preventDefault();
      // Auto-scroll near the viewport edges so long lists can be dragged
      // past one screen on a phone.
      if (event.clientY < 72) window.scrollBy(0, -14);
      else if (event.clientY > window.innerHeight - 72) window.scrollBy(0, 14);
      const under = document.elementFromPoint(event.clientX, event.clientY);
      if (!under) return;
      const row = under.closest<HTMLElement>(`[data-dnd-${session.attr}]`);
      const container = under.closest<HTMLElement>(`[data-dnd-${session.attr}-container]`);
      if (row) {
        const rect = row.getBoundingClientRect();
        const nextId = session.onMove(session.dragId, {
          targetId: row.dataset[`dnd${session.attr[0].toUpperCase()}${session.attr.slice(1)}`] ?? null,
          containerId: container?.dataset[`dnd${session.attr[0].toUpperCase()}${session.attr.slice(1)}Container`] ?? null,
          before: event.clientY < rect.top + rect.height / 2,
        });
        if (typeof nextId === "string") {
          session.dragId = nextId;
          setDraggingId(nextId);
        }
      } else if (container) {
        const nextId = session.onMove(session.dragId, {
          targetId: null,
          containerId: container.dataset[`dnd${session.attr[0].toUpperCase()}${session.attr.slice(1)}Container`] ?? null,
          before: false,
        });
        if (typeof nextId === "string") {
          session.dragId = nextId;
          setDraggingId(nextId);
        }
      }
    };
    const onPointerUp = (event: PointerEvent) => {
      if (sessionRef.current?.pointerId === event.pointerId) finish(false);
    };
    const onPointerCancel = (event: PointerEvent) => {
      if (sessionRef.current?.pointerId === event.pointerId) finish(true);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && sessionRef.current) finish(true);
    };
    window.addEventListener("pointermove", onPointerMove, { passive: false });
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerCancel);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerCancel);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [finish]);

  const startDrag = useCallback(
    (
      event: ReactPointerEvent,
      dragId: string,
      attr: string,
      onMove: DragSession["onMove"],
      onEnd: DragSession["onEnd"]
    ) => {
      if (event.button !== undefined && event.button !== 0) return;
      event.preventDefault();
      sessionRef.current = { dragId, attr, pointerId: event.pointerId, onMove, onEnd };
      setDraggingId(dragId);
    },
    []
  );

  return { draggingId, startDrag };
}

/** The grab handle. Big enough for a finger; never scrolls the page. */
export function DragHandle({
  label,
  disabled,
  onPointerDown,
}: {
  label: string;
  disabled?: boolean;
  onPointerDown: (event: ReactPointerEvent) => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onPointerDown={onPointerDown}
      style={{
        touchAction: "none",
        cursor: disabled ? "default" : "grab",
        minWidth: 36,
        minHeight: 36,
        padding: "4px 8px",
        background: "transparent",
        border: "none",
        color: "inherit",
        fontSize: 16,
        lineHeight: 1,
        userSelect: "none",
        WebkitUserSelect: "none",
        flexShrink: 0,
      }}
    >
      <span aria-hidden="true">☷</span>
    </button>
  );
}

/** Keyboard/tap alternative present on every draggable row. */
export function UpDownButtons({
  onUp,
  onDown,
  disableUp,
  disableDown,
  upLabel,
  downLabel,
  className = "button button-small button-secondary",
}: {
  onUp: () => void;
  onDown: () => void;
  disableUp?: boolean;
  disableDown?: boolean;
  upLabel: string;
  downLabel: string;
  className?: string;
}) {
  return (
    <>
      <button type="button" className={className} onClick={onUp} disabled={disableUp} aria-label={upLabel} title={upLabel} style={{ minWidth: 36, minHeight: 36 }}>
        ↑
      </button>
      <button type="button" className={className} onClick={onDown} disabled={disableDown} aria-label={downLabel} title={downLabel} style={{ minWidth: 36, minHeight: 36 }}>
        ↓
      </button>
    </>
  );
}
