"use client";

// Lesson resources (checklist pages, PDFs) — Batch 16 (Ahmed 2026-12-19).
//
// Checklist images used to open in an external page (target=_blank on
// the signed-file route). They now open inside a floating window over
// the lesson: the image itself, prev/next between the lesson's pages,
// a counter, click-to-zoom, and close on backdrop / Esc / ×. PDFs get
// the same floating window with an embedded viewer. Plain external
// links keep opening outside, as before.

import { useCallback, useEffect, useMemo, useState } from "react";
import { BilingualText } from "./bilingual-text";

export type GalleryResource = {
  id: string;
  title_ar: string;
  title_en: string;
  href: string | null;
  kind: "image" | "pdf" | "link";
};

export function ResourceGallery({ items, ar }: { items: GalleryResource[]; ar: boolean }) {
  const viewable = useMemo(() => items.filter((item) => item.href && item.kind !== "link"), [items]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [zoomed, setZoomed] = useState(false);
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const openIndex = openId ? viewable.findIndex((item) => item.id === openId) : -1;
  const current = openIndex >= 0 ? viewable[openIndex] : null;

  const close = useCallback(() => {
    setOpenId(null);
    setZoomed(false);
  }, []);
  const step = useCallback(
    (delta: number) => {
      if (openIndex < 0 || viewable.length === 0) return;
      const next = (openIndex + delta + viewable.length) % viewable.length;
      setOpenId(viewable[next].id);
      setZoomed(false);
    },
    [openIndex, viewable]
  );

  // Batch 34: warm first checklist page on lesson open + next page while viewing
  useEffect(() => {
    const first = viewable.find((i) => i.kind === "image");
    if (first?.href) { const img = new Image(); img.src = first.href; }
  }, [viewable]);
  useEffect(() => {
    if (openIndex < 0) return;
    const next = viewable[(openIndex + 1) % viewable.length];
    if (next?.kind === "image" && next.href) { const img = new Image(); img.src = next.href; }
  }, [openIndex, viewable]);
  useEffect(() => {
    if (!current) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
      if (event.key === "ArrowLeft") step(ar ? 1 : -1);
      if (event.key === "ArrowRight") step(ar ? -1 : 1);
    };
    document.addEventListener("keydown", onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [current, close, step, ar]);

  return (
    <>
      <ul>
        {items.map((item) => (
          <li key={item.id}>
            {item.href && item.kind !== "link" ? (
              <button type="button" className="resource-open-button" onClick={() => { setOpenId(item.id); setZoomed(false); }}>
                <BilingualText en={item.title_en} ar={item.title_ar} layout="inline" />
                <span>{ar ? "فتح هنا" : "Open here"}</span>
              </button>
            ) : item.href ? (
              <a href={item.href} target="_blank" rel="noreferrer">
                <BilingualText en={item.title_en} ar={item.title_ar} layout="inline" />
                <span>{ar ? "فتح المورد ↗" : "Open resource ↗"}</span>
              </a>
            ) : (
              <BilingualText en={item.title_en} ar={item.title_ar} layout="inline" />
            )}
          </li>
        ))}
      </ul>

      {current && (
        <div className="resource-lightbox-backdrop" role="dialog" aria-modal="true" aria-label={current.title_en || current.title_ar} onClick={close}>
          <div className="resource-lightbox" onClick={(event) => event.stopPropagation()}>
            <header className="resource-lightbox-header">
              <strong>
                <BilingualText en={current.title_en} ar={current.title_ar} layout="inline" />
              </strong>
              <span className="resource-lightbox-counter">
                {openIndex + 1} / {viewable.length}
              </span>
              <button type="button" className="resource-lightbox-close" aria-label={ar ? "إغلاق" : "Close"} onClick={close}>
                ×
              </button>
            </header>
            <div className={`resource-lightbox-body${zoomed ? " is-zoomed" : ""}`}>
              {current.kind === "image" ? (
                // Signed, short-lived storage URL — next/image cannot
                // optimize it, and the plain img keeps the exact file.
                <>
                {loadedId !== current.id && <div className="media-loading" role="status">{ar ? "جارٍ تحميل الصورة…" : "Loading image…"}</div>}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={current.href!}
                  decoding="async"
                  fetchPriority="high"
                  onLoad={() => setLoadedId(current.id)}
                  alt={current.title_en || current.title_ar}
                  draggable={false}
                  onContextMenu={(event) => event.preventDefault()}
                  onClick={() => setZoomed((value) => !value)}
                  title={ar ? "اضغط للتكبير / التصغير" : "Click to zoom"}
                /></>
              ) : (
                <iframe src={current.href!} title={current.title_en || current.title_ar} />
              )}
            </div>
            {viewable.length > 1 && (
              <footer className="resource-lightbox-footer">
                <button type="button" onClick={() => step(-1)}>
                  {ar ? "‹ السابق" : "‹ Previous"}
                </button>
                <button type="button" onClick={() => step(1)}>
                  {ar ? "التالي ›" : "Next ›"}
                </button>
              </footer>
            )}
          </div>
        </div>
      )}
    </>
  );
}
