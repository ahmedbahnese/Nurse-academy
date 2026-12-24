"use client";

import Link from "next/link";
import { initialsOf } from "@/lib/course-cards";
import { useMemo, useState } from "react";
import { useLanguage } from "@/components/language-provider";
import { FloatingWindow } from "@/components/floating-window";

export type InstructorSummary = {
  id: string;
  /** Display name only — email addresses are never read or shown. */
  display_name: string;
  courses: { id: string; title_ar: string; title_en: string; slug: string }[];
};

/**
 * Public instructors directory: teachers who have published courses.
 * A card's name opens a FloatingWindow detail view listing that
 * teacher's published courses. When the directory cannot be read for
 * the current viewer (no public read path exists for teacher names
 * yet — see app/instructors/page.tsx), an honest "not available yet"
 * state is shown instead of invented names.
 */
export function InstructorsDirectory({
  instructors = [],
  loadError = false,
  directoryUnavailable = false
}: {
  instructors?: InstructorSummary[];
  loadError?: boolean;
  directoryUnavailable?: boolean;
}) {
  const { locale } = useLanguage();
  const ar = locale === "ar";
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const term = query.trim().toLocaleLowerCase(ar ? "ar" : "en");
    if (!term) return instructors;
    return instructors.filter((instructor) =>
      `${instructor.display_name} ${instructor.courses.map((course) => `${course.title_ar} ${course.title_en}`).join(" ")}`
        .toLocaleLowerCase(ar ? "ar" : "en")
        .includes(term)
    );
  }, [instructors, query, ar]);

  const openInstructor = openId ? instructors.find((instructor) => instructor.id === openId) ?? null : null;

  return (
    <section className="section">
      <div className="container">
        {loadError && (
          <div className="data-status data-status-error" role="alert">
            {ar ? "تعذر تحميل دليل المدرسين الآن. لم تُستبدل ببيانات تجريبية." : "The instructor directory could not be loaded. No sample data was substituted."}
          </div>
        )}
        {directoryUnavailable && !loadError && (
          <div className="data-status" role="status">
            {ar
              ? "دليل المدرسين غير متاح للزوار بعد: لم تُفعَّل بعد طريقة عرض عامة لأسماء المدرسين، لذلك لا نعرض أسماء تجريبية. يمكن للمدرسين التواصل مع الإدارة عبر صفحة التواصل للانضمام إلى المنصة."
              : "The instructor directory is not yet available to visitors: no public way to display instructor names has been enabled yet, so no sample names are shown. Teachers can contact the administrators through the contact page to join the platform."}
          </div>
        )}
        {instructors.length > 0 && (
          <label className="search-box catalog-search">
            <span className="search-icon" aria-hidden="true">⌕</span>
            <span className="sr-only">{ar ? "بحث المدرسين" : "Search instructors"}</span>
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={ar ? "ابحث بالاسم أو الدورة" : "Search by name or course"}
            />
          </label>
        )}
        {filtered.length > 0 ? (
          <>
            <div className="catalog-results-heading">
              <div>
                <span className="section-kicker">{ar ? "من قاعدة البيانات" : "From the database"}</span>
                <h2>{ar ? "مدرسون لديهم دورات منشورة" : "Instructors with published courses"}</h2>
              </div>
              <span className="count-pill">{filtered.length}</span>
            </div>
            <div className="directory-grid">
              {filtered.map((instructor) => (
                <article className="directory-card" key={instructor.id}>
                  <span className="directory-avatar" aria-hidden="true">{initialsOf(instructor.display_name)}</span>
                  <div>
                    <h3>
                      <button type="button" className="text-link" onClick={() => setOpenId(instructor.id)}>
                        {instructor.display_name}
                      </button>
                    </h3>
                    <p>
                      {ar
                        ? `${instructor.courses.length} دورة منشورة`
                        : `${instructor.courses.length} published course${instructor.courses.length === 1 ? "" : "s"}`}
                    </p>
                    <div className="directory-meta">
                      <span className="meta-tag">{ar ? "مدرّس" : "Teacher"}</span>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </>
        ) : (
          !loadError && !directoryUnavailable && (
            <div className="empty-state">
              <h2>
                {instructors.length
                  ? ar
                    ? "لا توجد نتائج مطابقة"
                    : "No matching instructors"
                  : ar
                    ? "لا توجد ملفات مدرسين عامة منشورة"
                    : "No public instructor profiles yet"}
              </h2>
              <p>
                {instructors.length
                  ? ar
                    ? "غيّر كلمات البحث."
                    : "Adjust the search term."
                  : ar
                    ? "لن تظهر هنا إلا الملفات العامة المنشورة والمصرح بعرضها. لا نستخدم أسماء أو سجلات تجريبية."
                    : "Only public profiles that are actually published and authorized will appear here. No fictional names or records are used."}
              </p>
            </div>
          )
        )}
      </div>
      {openInstructor && (
        <FloatingWindow
          title={openInstructor.display_name}
          onClose={() => setOpenId(null)}
          closeLabel={ar ? "إغلاق" : "Close"}
          dir={ar ? "rtl" : "ltr"}
        >
          <p>
            {ar
              ? `دورات منشورة للمدرّس: ${openInstructor.courses.length}`
              : `Published courses by this instructor: ${openInstructor.courses.length}`}
          </p>
          <ul>
            {openInstructor.courses.map((course) => (
              <li key={course.id}>
                <Link href={`/courses/${course.slug}`}>
                  {ar ? (course.title_ar || course.title_en) : (course.title_en || course.title_ar)}
                </Link>
              </li>
            ))}
          </ul>
        </FloatingWindow>
      )}
    </section>
  );
}
