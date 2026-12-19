"use client";

// CMS homepage sections (Batch 19). Rendered on the homepage between the
// hero and the real course/academy sections, and in the admin draft
// preview. A section's stat/claim renders ONLY with a value and a source
// URL, linked to the source (no unverified numbers — Ahmed's rule).

import Link from "next/link";
import { useLanguage } from "@/components/language-provider";
import {
  sectionStat,
  visibleSorted,
  type HomepageSection
} from "@/lib/site-settings";

function SectionCard({ section, ar }: { section: HomepageSection; ar: boolean }) {
  const title = ar ? section.titleAr || section.titleEn : section.titleEn || section.titleAr;
  const body = ar ? section.bodyAr || section.bodyEn : section.bodyEn || section.bodyAr;
  const linkLabel = ar ? section.linkLabelAr || section.linkLabelEn : section.linkLabelEn || section.linkLabelAr;
  const stat = sectionStat(section);
  const statLabel = ar ? section.statLabelAr || section.statLabelEn : section.statLabelEn || section.statLabelAr;
  if (!title && !body && !stat) return null;

  return (
    <section className={`section-tight cms-section cms-section-${section.type}`}>
      <div className="container">
        <div className="cms-section-card">
          {section.imageUrl ? (
            // CMS image URL is admin-provided (http/https or internal,
            // sanitized in lib/site-settings); plain img avoids forcing
            // remotePatterns config for arbitrary hosts.
            // eslint-disable-next-line @next/next/no-img-element
            <img className="cms-section-image" src={section.imageUrl} alt={title} loading="lazy" />
          ) : null}
          <div className="cms-section-copy">
            {title ? <h2 className="section-title">{title}</h2> : null}
            {body ? <p className="section-copy">{body}</p> : null}
            {stat ? (
              <p className="cms-section-stat">
                <a href={stat.sourceUrl} target="_blank" rel="noopener noreferrer">
                  <strong>{stat.value}</strong>
                  {statLabel ? <span> {statLabel}</span> : null}
                  <small>{ar ? " (المصدر)" : " (source)"}</small>
                </a>
              </p>
            ) : null}
            {section.linkUrl && linkLabel ? (
              <p>
                <Link
                  href={section.linkUrl}
                  className={section.type === "cta" ? "button button-primary" : "text-link"}
                >
                  {linkLabel}
                </Link>
              </p>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}

export function CmsSections({ sections }: { sections: HomepageSection[] }) {
  const { locale } = useLanguage();
  const ar = locale === "ar";
  const visible = visibleSorted(sections);
  if (!visible.length) return null;
  return (
    <>
      {visible.map((section) => (
        <SectionCard key={section.id} section={section} ar={ar} />
      ))}
    </>
  );
}
