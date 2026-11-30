"use client";

import { useState } from "react";
import { FloatingWindow, FloatingWindowActions } from "@/components/floating-window";

/**
 * Confirmation dialog for sensitive admin actions (role changes,
 * revocations, deletes). Built on the shared FloatingWindow — never
 * modified here — and states exactly what is about to happen. The
 * action only runs when the admin clicks the explicit confirm button;
 * closing the window, pressing Escape, or clicking the backdrop
 * cancels it. Nothing is submitted by opening the dialog.
 */
export function ConfirmDialog({
  title,
  description,
  confirmLabel,
  cancelLabel = "إلغاء",
  danger = false,
  dir = "rtl",
  onConfirm,
  onCancel
}: {
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  dir?: "rtl" | "ltr";
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}) {
  const [pending, setPending] = useState(false);

  async function handleConfirm() {
    if (pending) return;
    setPending(true);
    try {
      await onConfirm();
    } finally {
      // A server-action redirect normally navigates away from here; the
      // reset only matters if the caller stays on the page (e.g. an
      // error path that re-renders instead of redirecting).
      setPending(false);
    }
  }

  return (
    <FloatingWindow dir={dir} title={title} onClose={onCancel} closeLabel={cancelLabel}>
      <p>{description}</p>
      <FloatingWindowActions>
        <button type="button" className="button button-secondary" onClick={onCancel} disabled={pending}>
          {cancelLabel}
        </button>
        <button
          type="button"
          className={`button ${danger ? "button-danger" : "button-primary"}`}
          onClick={handleConfirm}
          disabled={pending}
        >
          {pending ? "…" : confirmLabel}
        </button>
      </FloatingWindowActions>
    </FloatingWindow>
  );
}
