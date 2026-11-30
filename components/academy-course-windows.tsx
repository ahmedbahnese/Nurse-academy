"use client";

import Link from "next/link";
import { useState } from "react";
import { FloatingWindow, FloatingWindowActions } from "@/components/floating-window";

export type AcademyCourse = {
  id: string;
  title_ar: string;
  title_en: string;
  description_ar: string;
  description_en: string;
  slug: string;
  category_ar: string;
  category_en: string;
  level_ar: string;
  level_en: string;
};

/**
 * Published-course list on the public academy detail page. The cards are
 * unchanged from the server-rendered version except the title opens a
 * draggable quick-view window (same rows the page already fetched) with a
 * link to the full course page.
 */
export function AcademyCourseWindows({ courses }: { courses: AcademyCourse[] }) {
  const [selected, setSelected] = useState<AcademyCourse | null>(null);

  return (
    <>
      <div className="course-exams-grid">
        {courses.map((course) => (
          <article className="detail-card course-exam-card" key={course.id}>
            <h3><button type="button" className="instructor-course-title-button" onClick={() => setSelected(course)} aria-label={`${course.title_ar} — عرض التفاصيل`}>{course.title_ar}</button></h3>
            <p dir="ltr">{course.title_en}</p>
            <small>{course.category_ar || course.category_en || "تعليم التمريض"}{course.level_ar ? ` · ${course.level_ar}` : ""}</small>
            <Link className="button button-secondary button-small" href={`/courses/${course.slug}`}>عرض الدورة</Link>
          </article>
        ))}
      </div>
      {selected && (
        <FloatingWindow dir="rtl" title={selected.title_ar} onClose={() => setSelected(null)} closeLabel="إغلاق">
          <p dir="ltr">{selected.title_en}</p>
          {selected.description_ar ? <p>{selected.description_ar}</p> : <p>لم تُضف نبذة لهذه الدورة بعد.</p>}
          <div className="floating-window-facts">
            <span>التصنيف: {selected.category_ar || selected.category_en || "تعليم التمريض"}</span>
            {selected.level_ar && <span>المستوى: {selected.level_ar}</span>}
          </div>
          <FloatingWindowActions>
            <Link className="fw-primary" href={`/courses/${selected.slug}`} onClick={() => setSelected(null)}>عرض الدورة</Link>
          </FloatingWindowActions>
        </FloatingWindow>
      )}
    </>
  );
}
