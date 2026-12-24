import Link from "next/link";
import type { ManagedCourse } from "@/lib/supabase/types";
import { coverClassFor, durationLabel, initialsOf, type CourseCardData } from "@/lib/course-cards";
import { CourseTitle } from "@/components/course-title";
import { BilingualText } from "@/components/bilingual-text";

/**
 * Course card (Batch 22, Siraj-style): pastel cover with icon glyph +
 * category chip, bilingual title (English main, small Arabic — Batch
 * 15), real lessons/exams/duration counts when known, publishing
 * academy, free badge (platform is 100% free). No rating/price/
 * student count — none exist in the data.
 */
export function ManagedCourseCard({ course, locale }: { course: ManagedCourse | CourseCardData; locale: "ar" | "en" }) {
  const ar = locale === "ar";
  const category = course.category_en || course.category_ar;
  const level = course.level_en || course.level_ar;
  const hasDescription = Boolean(course.description_en.trim() || course.description_ar.trim());
  const rich = course as Partial<CourseCardData>;
  const lessons = rich.lessonsCount ?? null;
  const exams = rich.examsCount ?? null;
  const duration = durationLabel(rich.totalDurationMinutes ?? null, locale);
  const academyName = ar
    ? rich.academyNameAr || rich.academyNameEn
    : rich.academyNameEn || rich.academyNameAr;

  return (
    <article className="course-card">
      <Link href={`/courses/${course.slug}`} className={`course-cover ${coverClassFor(course.slug)}`} aria-hidden="true" tabIndex={-1}>
        <span className="cover-sparkle">✦</span>
        <span className="cover-icon">{initialsOf(course.title_en || course.title_ar)}</span>
        <span className="course-category">{category || (ar ? "دورة منشورة" : "Published course")}</span>
      </Link>
      <div className="course-body">
        <div className="course-meta">
          <span className="status-pill status-free">{ar ? "مجاني" : "Free"}</span>
          {level && <span>{level}</span>}
          {duration && <span>◷ {duration}</span>}
        </div>
        <h3 className="course-title"><Link href={`/courses/${course.slug}`}><CourseTitle titleEn={course.title_en} titleAr={course.title_ar} /></Link></h3>
        <div className="course-description">
          {hasDescription ? (
            <BilingualText en={course.description_en} ar={course.description_ar} />
          ) : (
            ar ? "لم تُضف نبذة لهذه الدورة بعد." : "No course description has been added yet."
          )}
        </div>
        {(lessons !== null || exams !== null) && (
          <div className="course-counts">
            {lessons !== null && <span>▶ {lessons} {ar ? "درس" : "lessons"}</span>}
            {exams !== null && <span>✓ {exams} {ar ? "امتحان" : "exams"}</span>}
          </div>
        )}
        <div className="course-bottom">
          <span className="course-instructor">
            <span className="course-academy-initial" aria-hidden="true">{initialsOf(academyName || "Nurse Academy")}</span>
            {academyName || "Nurse Academy"}
          </span>
          <Link className="course-open" href={`/courses/${course.slug}`}>{ar ? "التفاصيل ←" : "Details →"}</Link>
        </div>
      </div>
    </article>
  );
}
