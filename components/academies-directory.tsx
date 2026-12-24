"use client";

import Link from "next/link";
import { initialsOf } from "@/lib/course-cards";
import { useMemo, useState } from "react";
import { useLanguage } from "@/components/language-provider";
import { FloatingWindow } from "@/components/floating-window";

export type AcademySummary = {
  id: string;
  slug: string;
  name_ar: string;
  name_en: string;
  description_ar: string;
  description_en: string;
};

/**
 * Public academies directory, fed by real rows from the server page.
 * A card's title opens a FloatingWindow detail view (description +
 * course count + link to the full profile). An unreadable course count
 * is shown as nothing — never as a false zero.
 */
export function AcademiesDirectory({
  academies = [],
  loadError = false,
  courseCounts = {}
}: {
  academies?: AcademySummary[];
  loadError?: boolean;
  courseCounts?: Record<string, number>;
}) {
  const { locale } = useLanguage();
  const ar = locale === "ar";
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const term = query.trim().toLocaleLowerCase(ar ? "ar" : "en");
    if (!term) return academies;
    return academies.filter((academy) =>
      `${academy.name_ar} ${academy.name_en} ${academy.description_ar} ${academy.description_en}`
        .toLocaleLowerCase(ar ? "ar" : "en")
        .includes(term)
    );
  }, [academies, query, ar]);

  const openAcademy = openId ? academies.find((academy) => academy.id === openId) ?? null : null;

  return (
    <section className="section">
      <div className="container">
        {loadError && (
          <div className="data-status data-status-error" role="alert">
            {ar ? "تعذر تحميل دليل الأكاديميات الآن. لم تُستبدل ببيانات تجريبية." : "The academy directory could not be loaded. No sample data was substituted."}
          </div>
        )}
        {academies.length > 0 && (
          <label className="search-box catalog-search">
            <span className="search-icon" aria-hidden="true">⌕</span>
            <span className="sr-only">{ar ? "بحث الأكاديميات" : "Search academies"}</span>
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={ar ? "ابحث بالاسم أو الوصف" : "Search by name or description"}
            />
          </label>
        )}
        {filtered.length > 0 ? (
          <>
            <div className="catalog-results-heading">
              <div>
                <span className="section-kicker">{ar ? "من قاعدة البيانات" : "From the database"}</span>
                <h2>{ar ? "الأكاديميات المنشورة" : "Published academies"}</h2>
              </div>
              <span className="count-pill">{filtered.length}</span>
            </div>
            <div className="directory-grid">
              {filtered.map((academy) => {
                const name = ar ? (academy.name_ar || academy.name_en) : (academy.name_en || academy.name_ar);
                const description = ar ? (academy.description_ar || academy.description_en) : (academy.description_en || academy.description_ar);
                const courseCount = courseCounts[academy.id];
                return (
                  <article className="directory-card" key={academy.id}>
                    <span className="directory-avatar" aria-hidden="true">{initialsOf(name)}</span>
                    <div>
                      <h3>
                        <button type="button" className="text-link" onClick={() => setOpenId(academy.id)}>
                          {name}
                        </button>
                      </h3>
                      <p>{description || (ar ? "ملف أكاديمية عام في Nurse Academy." : "A public academy profile on Nurse Academy.")}</p>
                      <div className="directory-meta">
                        {typeof courseCount === "number" && (
                          <span className="meta-tag">
                            {ar ? `${courseCount} دورة مرتبطة` : `${courseCount} linked course${courseCount === 1 ? "" : "s"}`}
                          </span>
                        )}
                        <Link className="course-open" href={`/academies/${academy.slug}`}>
                          {ar ? "عرض الملف ←" : "View profile →"}
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        ) : (
          !loadError && (
            <div className="empty-state">
              <h2>
                {academies.length
                  ? ar
                    ? "لا توجد نتائج مطابقة"
                    : "No matching academies"
                  : ar
                    ? "لا توجد أكاديميات منشورة حاليًا"
                    : "No published academies yet"}
              </h2>
              <p>
                {academies.length
                  ? ar
                    ? "غيّر كلمات البحث."
                    : "Adjust the search term."
                  : ar
                    ? "سيعرض هذا الدليل ملفات الأكاديميات الفعلية عندما تتوفر سجلات عامة مخولة. لا تُعرض ملفات أو أرقام تجريبية."
                    : "This directory will list real academy profiles when authorized public records are available. No sample profiles or counts are shown."}
              </p>
            </div>
          )
        )}
      </div>
      {openAcademy && (
        <FloatingWindow
          title={ar ? (openAcademy.name_ar || openAcademy.name_en) : (openAcademy.name_en || openAcademy.name_ar)}
          onClose={() => setOpenId(null)}
          closeLabel={ar ? "إغلاق" : "Close"}
          dir={ar ? "rtl" : "ltr"}
        >
          <p>{(ar ? openAcademy.description_ar || openAcademy.description_en : openAcademy.description_en || openAcademy.description_ar) || (ar ? "لم تُضف نبذة لهذه الأكاديمية بعد." : "No description has been added for this academy yet.")}</p>
          {typeof courseCounts[openAcademy.id] === "number" && (
            <p>
              {ar
                ? `الدورات المرتبطة بهذه الأكاديمية: ${courseCounts[openAcademy.id]}`
                : `Courses linked to this academy: ${courseCounts[openAcademy.id]}`}
            </p>
          )}
          <p>
            <Link href={`/academies/${openAcademy.slug}`} className="button button-primary">
              {ar ? "عرض الملف الكامل" : "View full profile"}
            </Link>
          </p>
        </FloatingWindow>
      )}
    </section>
  );
}
