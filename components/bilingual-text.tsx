import type { ReactNode } from "react";

/**
 * Bilingual course content (Batch 15, Ahmed 2026-12-11): inside the
 * courses everything reads English-first with the Arabic translation
 * smaller underneath — section/lesson/exam titles, descriptions,
 * summaries, checklist items, question prompts. Same pattern as
 * CourseTitle (Batch 13), generalized for any course text, whichever
 * interface language is active. Either side may be empty: a missing
 * English text falls back to Arabic as the main line, and a missing
 * Arabic text simply shows nothing underneath. `layout="inline"` keeps
 * both on one flowing line (breadcrumbs, meta rows); the default stacks.
 */
export function BilingualText({ en, ar, layout = "stacked" }: { en: string; ar: string; layout?: "stacked" | "inline" }): ReactNode {
  const enText = en.trim();
  const arText = ar.trim();
  if (!enText && !arText) return null;
  if (!enText) {
    return (
      <span className={`bilingual-text${layout === "inline" ? " is-inline" : ""}`}>
        <span className="bilingual-main" dir="rtl" lang="ar">{arText}</span>
      </span>
    );
  }
  return (
    <span className={`bilingual-text${layout === "inline" ? " is-inline" : ""}`}>
      <span className="bilingual-main" dir="ltr" lang="en">{enText}</span>
      {arText && (
        <span className="bilingual-secondary" dir="rtl" lang="ar">{arText}</span>
      )}
    </span>
  );
}
