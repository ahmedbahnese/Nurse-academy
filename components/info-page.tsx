import type { ReactNode } from "react";

/**
 * One bilingual content block for the public info pages (About, Help,
 * Privacy, Terms). Arabic first, English as a secondary line — the same
 * pattern as app/academies/[slug]/page.tsx. Server-only; no client JS.
 */
export function InfoBlock({
  titleAr,
  titleEn,
  childrenAr,
  childrenEn
}: {
  titleAr: string;
  titleEn: string;
  childrenAr: ReactNode;
  childrenEn?: ReactNode;
}) {
  return (
    <article className="detail-card">
      <h2>{titleAr}</h2>
      <div>{childrenAr}</div>
      {childrenEn ? (
        <p dir="ltr" lang="en">
          <strong>{titleEn} — </strong>
          {childrenEn}
        </p>
      ) : null}
    </article>
  );
}
