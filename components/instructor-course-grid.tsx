"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { FloatingWindow, FloatingWindowActions, FloatingWindowEmpty, FloatingWindowList, FloatingWindowRow } from "@/components/floating-window";
import type { CourseStatus, ManagedCourse } from "@/lib/supabase/types";

type AssignedCourse = Pick<ManagedCourse, "id" | "title_ar" | "title_en" | "slug" | "category_ar" | "category_en" | "status" | "updated_at">;

/**
 * Stats + assigned-course grid for the legacy instructor page
 * (/dashboard/instructor). Client-side only so the stat cards can open
 * breakdown windows and course titles can open a detail window; all rows
 * come from the server-fetched `courses` prop — nothing new is fetched.
 */
export function InstructorCourseGrid({ courses, hasError, isEnglish }: { courses: AssignedCourse[]; hasError: boolean; isEnglish: boolean }) {
  const [statWindow, setStatWindow] = useState<"all" | CourseStatus | null>(null);
  const [detailCourse, setDetailCourse] = useState<AssignedCourse | null>(null);

  const counts = useMemo(() => ({
    total: courses.length,
    published: courses.filter((course) => course.status === "published").length,
    draft: courses.filter((course) => course.status === "draft").length
  }), [courses]);

  function statusLabel(status: CourseStatus) {
    if (status === "published") return isEnglish ? "Published" : "منشورة";
    if (status === "draft") return isEnglish ? "Draft" : "مسودة";
    return isEnglish ? "Archived" : "مؤرشفة";
  }

  function courseTitle(course: AssignedCourse) {
    return isEnglish ? course.title_en : course.title_ar;
  }

  const statCards: { id: "all" | CourseStatus; label: string; value: number }[] = [
    { id: "all", label: isEnglish ? "Assigned courses" : "الدورات المسندة", value: counts.total },
    { id: "published", label: isEnglish ? "Published" : "منشورة", value: counts.published },
    { id: "draft", label: isEnglish ? "Drafts" : "مسودات", value: counts.draft }
  ];

  return (
    <>
      <section className="instructor-stats" aria-label={isEnglish ? "Course summary" : "ملخص الدورات"}>
        {statCards.map((card) => (
          <button key={card.id} type="button" className="instructor-stat-card" onClick={() => setStatWindow(card.id)} aria-label={`${card.label}: ${hasError ? "—" : card.value} — ${isEnglish ? "view details" : "عرض التفاصيل"}`} disabled={hasError}>
            <span>{card.label}</span>
            <strong>{hasError ? "—" : card.value}</strong>
            <small>{isEnglish ? "View details →" : "عرض التفاصيل ←"}</small>
          </button>
        ))}
      </section>

      <section className="instructor-section">
        <div className="instructor-section-heading">
          <div>
            <span className="instructor-kicker">{isEnglish ? "YOUR COURSES" : "دوراتك"}</span>
            <h2>{isEnglish ? "Assigned courses" : "الدورات المسندة إليك"}</h2>
          </div>
          <span className="instructor-count">{courses.length}</span>
        </div>

        {hasError ? (
          <div className="instructor-empty"><h3>{isEnglish ? "Courses could not be loaded" : "تعذر تحميل الدورات"}</h3><p>{isEnglish ? "Please try again later. Your access scope has not been changed." : "يرجى المحاولة لاحقًا. لم يتغير نطاق صلاحياتك."}</p></div>
        ) : courses.length === 0 ? (
          <div className="instructor-empty"><h3>{isEnglish ? "No assigned courses yet" : "لا توجد دورات مسندة بعد"}</h3><p>{isEnglish ? "Courses assigned to your instructor account will appear here." : "ستظهر هنا الدورات التي يسندها مدير الأكاديمية إلى حسابك."}</p></div>
        ) : (
          <div className="instructor-course-grid">
            {courses.map((course) => (
              <article className="instructor-course-card" key={course.id}>
                <div className="instructor-course-card-top"><span className={`instructor-status instructor-status-${course.status}`}>{statusLabel(course.status)}</span><span aria-hidden="true">✦</span></div>
                <h3><button type="button" className="instructor-course-title-button" onClick={() => setDetailCourse(course)} aria-label={`${courseTitle(course)} — ${isEnglish ? "view details" : "عرض التفاصيل"}`}>{courseTitle(course)}</button></h3>
                <p>{isEnglish ? (course.category_en || course.category_ar || "Nursing education") : (course.category_ar || course.category_en || "تعليم التمريض")}</p>
                <div className="instructor-course-card-footer"><Link href={`/dashboard/instructor/courses/${course.id}`}>{isEnglish ? "Open builder →" : "فتح المنشئ ←"}</Link>{course.status === "published" && <Link href={`/courses/${course.slug}`}>{isEnglish ? "View course →" : "عرض الدورة ←"}</Link>}</div>
              </article>
            ))}
          </div>
        )}
      </section>

      {statWindow && (() => {
        const bucket = statWindow === "all" ? courses : courses.filter((course) => course.status === statWindow);
        const card = statCards.find((item) => item.id === statWindow);
        return <FloatingWindow dir={isEnglish ? "ltr" : "rtl"} title={`${card?.label ?? ""} (${bucket.length})`} onClose={() => setStatWindow(null)} closeLabel={isEnglish ? "Close" : "إغلاق"}>
          {bucket.length === 0 ? (
            <FloatingWindowEmpty>{isEnglish ? "No courses in this group yet." : "لا توجد دورات في هذه الفئة بعد."}</FloatingWindowEmpty>
          ) : (
            <FloatingWindowList>{bucket.map((course) => <FloatingWindowRow key={course.id} title={courseTitle(course)} meta={statusLabel(course.status)} href={`/dashboard/instructor/courses/${course.id}`} onNavigate={() => setStatWindow(null)} />)}</FloatingWindowList>
          )}
        </FloatingWindow>;
      })()}
      {detailCourse && (
        <FloatingWindow dir={isEnglish ? "ltr" : "rtl"} title={courseTitle(detailCourse)} onClose={() => setDetailCourse(null)} closeLabel={isEnglish ? "Close" : "إغلاق"}>
          <div className="floating-window-facts">
            <span>{isEnglish ? "Status" : "الحالة"}: {statusLabel(detailCourse.status)}</span>
            <span>{isEnglish ? "Category" : "التصنيف"}: {isEnglish ? (detailCourse.category_en || detailCourse.category_ar || "—") : (detailCourse.category_ar || detailCourse.category_en || "—")}</span>
          </div>
          <p>{isEnglish ? "This course is assigned to your instructor account. Open the builder to author lessons and manage exams." : "هذه الدورة مسندة إلى حساب المدرّس الحالي. افتح المنشئ لإنشاء الدروس وإدارة الامتحانات."}</p>
          <FloatingWindowActions>
            <Link className="fw-primary" href={`/dashboard/instructor/courses/${detailCourse.id}`} onClick={() => setDetailCourse(null)}>{isEnglish ? "Open builder" : "فتح المنشئ"}</Link>
            {detailCourse.status === "published" && <Link className="fw-secondary" href={`/courses/${detailCourse.slug}`} onClick={() => setDetailCourse(null)}>{isEnglish ? "View course" : "عرض الدورة"}</Link>}
          </FloatingWindowActions>
        </FloatingWindow>
      )}
    </>
  );
}
