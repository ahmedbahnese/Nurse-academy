"use client";

// Batch 28 content protection (Ahmed: no screenshots / screen
// recording / video downloads). Honest scope: a web page cannot truly
// block OS screenshots or an external camera/recorder — these are
// deterrents (no download button, no right-click save, no copy/print
// shortcuts on lesson content). Ahmed declined a watermark.
// Real DRM is a paid service and stays out under the free rule.

import { useEffect, useState, type ReactNode } from "react";

export function ProtectedContent({ ar, children }: { ar: boolean; children: ReactNode }) {
  const [notice, setNotice] = useState(false);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const inField = !!target?.closest("input, textarea, select, [contenteditable='true']");
      if (inField) return;
      const key = event.key.toLowerCase();
      const blocked =
        event.key === "PrintScreen" ||
        ((event.ctrlKey || event.metaKey) && ["s", "p", "u"].includes(key));
      if (blocked) {
        event.preventDefault();
        setNotice(true);
        window.setTimeout(() => setNotice(false), 2600);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div
      className="protected-content"
      onContextMenu={(event) => {
        if (!(event.target as HTMLElement).closest("input, textarea, select, [contenteditable='true']")) {
          event.preventDefault();
        }
      }}
      onDragStart={(event) => event.preventDefault()}
      onCopy={(event) => {
        if (!(event.target as HTMLElement).closest("input, textarea, select, [contenteditable='true']")) {
          event.preventDefault();
        }
      }}
    >
      {children}
      {notice && (
        <p className="content-guard-notice" role="status">
          {ar
            ? "محتوى الدروس للعرض داخل المنصة فقط — التحميل والطباعة غير متاحين."
            : "Lesson content is for viewing inside the platform only — download and print are disabled."}
        </p>
      )}
    </div>
  );
}
