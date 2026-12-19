"use client";

import { useEffect, useRef } from "react";
import { startRolePreviewAction } from "../actions";
import type { PreviewRole } from "@/lib/role-preview";

/**
 * Auto-submit bridge for the role-preview entry (Batch 18). Next.js
 * forbids setting cookies during Server Component render, so the
 * preview page renders this form and it submits itself immediately;
 * the Server Action sets the preview cookies and redirects to the
 * role's real dashboard. The visible button is the no-JS fallback.
 */
export function StartPreviewForm({ role, label }: { role: PreviewRole; label: string }) {
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    formRef.current?.requestSubmit();
  }, []);
  return (
    <form ref={formRef} action={startRolePreviewAction}>
      <input type="hidden" name="role" value={role} />
      <p>جارٍ فتح المنصة بدور {label}…</p>
      <button type="submit" className="button button-primary">
        فتح المنصة بدور {label}
      </button>
    </form>
  );
}
