"use client";

import { createPortal } from "react-dom";
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";

/**
 * Draggable, closable floating window used for detail views across the
 * dashboards (stat breakdowns, course details, academy course previews).
 *
 * Written for this codebase: a client component that renders through a
 * portal, drags by its header with pointer events, stays inside the
 * viewport, and degrades to a full-width bottom sheet on small screens
 * (dragging is disabled there). No data is fetched here — callers pass
 * already-fetched rows as children.
 */
export function FloatingWindow({
  title,
  onClose,
  closeLabel = "Close",
  width = 560,
  dir,
  children
}: {
  title: ReactNode;
  onClose: () => void;
  closeLabel?: string;
  width?: number;
  /** Text direction for the window (it portals to <body>, outside the dashboard's dir container). */
  dir?: "rtl" | "ltr";
  children: ReactNode;
}) {
  // Client-only mount: useSyncExternalStore returns false during SSR (so
  // the portal never renders on the server and there is no hydration
  // mismatch) and true after hydration — no setState-in-effect needed.
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
  const [position, setPosition] = useState<{ x: number; y: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const windowRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);

  // Focus the dialog, lock body scroll, and close on Escape while open.
  useEffect(() => {
    if (!mounted) return;
    dialogRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [mounted, onClose]);

  function onHeaderPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    // On small screens the window is a bottom sheet; dragging is disabled there.
    if (window.innerWidth <= 640) return;
    // Never start a drag from a control inside the header (e.g. the close button).
    if ((event.target as HTMLElement).closest("button, a, input, select")) return;
    const rect = windowRef.current?.getBoundingClientRect();
    if (!rect) return;
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: rect.left,
      originY: rect.top
    };
    setPosition({ x: rect.left, y: rect.top });
    setDragging(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onHeaderPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const widthNow = windowRef.current?.offsetWidth ?? width;
    const nextX = Math.min(
      Math.max(drag.originX + event.clientX - drag.startX, -widthNow + 140),
      window.innerWidth - 140
    );
    const nextY = Math.min(
      Math.max(drag.originY + event.clientY - drag.startY, 8),
      window.innerHeight - 64
    );
    setPosition({ x: nextX, y: nextY });
  }

  function onHeaderPointerUp(event: React.PointerEvent<HTMLDivElement>) {
    if (dragRef.current?.pointerId === event.pointerId) {
      dragRef.current = null;
      setDragging(false);
    }
  }

  function onBackdropMouseDown(event: React.MouseEvent<HTMLDivElement>) {
    if (event.target === event.currentTarget) onClose();
  }

  if (!mounted) return null;

  const style: CSSProperties =
    position === null
      ? { width: `min(${width}px, calc(100vw - 32px))` }
      : {
          width: `min(${width}px, calc(100vw - 32px))`,
          left: position.x,
          top: position.y,
          transform: "none"
        };

  return createPortal(
    <div className="floating-window-backdrop" dir={dir} onMouseDown={onBackdropMouseDown}>
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === "string" ? title : undefined}
        className="floating-window glass-sheet"
        style={style}
      >
        <div
          ref={windowRef}
          className={`floating-window-header${dragging ? " is-dragging" : ""}`}
          onPointerDown={onHeaderPointerDown}
          onPointerMove={onHeaderPointerMove}
          onPointerUp={onHeaderPointerUp}
          onPointerCancel={onHeaderPointerUp}
        >
          <span className="floating-window-drag-hint" aria-hidden="true">⠿</span>
          <span className="floating-window-title">{title}</span>
          <button
            type="button"
            className="floating-window-close"
            onClick={onClose}
            aria-label={closeLabel}
          >
            ✕
          </button>
        </div>
        <div className="floating-window-body">{children}</div>
      </div>
    </div>,
    document.body
  );
}

/** Shared list/row building blocks for floating-window detail content. */
export function FloatingWindowList({ children }: { children: ReactNode }) {
  return <div className="floating-window-list">{children}</div>;
}

export function FloatingWindowRow({
  title,
  meta,
  href,
  onNavigate
}: {
  title: ReactNode;
  meta?: ReactNode;
  href?: string;
  onNavigate?: () => void;
}) {
  const inner = (
    <>
      <span className="floating-window-row-title">{title}</span>
      {meta ? <span className="floating-window-row-meta">{meta}</span> : null}
    </>
  );
  if (href) {
    return (
      <a className="floating-window-row floating-window-row-link" href={href} onClick={onNavigate}>
        {inner}
        <span className="floating-window-row-arrow" aria-hidden="true">←</span>
      </a>
    );
  }
  return <div className="floating-window-row">{inner}</div>;
}

export function FloatingWindowEmpty({ children }: { children: ReactNode }) {
  return <p className="floating-window-empty">{children}</p>;
}

export function FloatingWindowActions({ children }: { children: ReactNode }) {
  return <div className="floating-window-actions">{children}</div>;
}
