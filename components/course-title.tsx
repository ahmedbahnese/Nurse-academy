import type { ReactNode } from "react";

/**
 * Bilingual course name (Batch 13): the English name is always the main
 * line and the Arabic name sits under it in smaller type — on every
 * surface, whichever interface language is active. Either side may be
 * empty: a missing English name falls back to Arabic as the main line,
 * and a missing Arabic name simply shows nothing underneath.
 * `layout="inline"` keeps both names on one flowing line (for meta text
 * such as a plan row); the default stacks them.
 */
export function CourseTitle({ titleEn, titleAr, layout = "stacked" }: { titleEn: string; titleAr: string; layout?: "stacked" | "inline" }): ReactNode {
  const en = titleEn.trim();
  const ar = titleAr.trim();
  if (!en && !ar) return null;
  if (!en) {
    return (
      <span className={`course-title-bilingual${layout === "inline" ? " is-inline" : ""}`}>
        <span className="course-title-main" dir="rtl" lang="ar">{ar}</span>
      </span>
    );
  }
  return (
    <span className={`course-title-bilingual${layout === "inline" ? " is-inline" : ""}`}>
      <span className="course-title-main" dir="ltr" lang="en">{en}</span>
      {ar && (
        <span className="course-title-secondary" dir="rtl" lang="ar">{ar}</span>
      )}
    </span>
  );
}
