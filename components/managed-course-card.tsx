import Link from "next/link";
import type { ManagedCourse } from "@/lib/supabase/types";
import { CourseTitle } from "@/components/course-title";
import { BilingualText } from "@/components/bilingual-text";

export function ManagedCourseCard({ course, locale }: { course: ManagedCourse; locale: "ar" | "en" }) {
  const ar = locale === "ar";
  // Batch 15: course text reads English-first with small Arabic, like the
  // course name — category/level lead with English, description bilingual.
  const category = course.category_en || course.category_ar;
  const level = course.level_en || course.level_ar;
  const hasDescription = Boolean(course.description_en.trim() || course.description_ar.trim());

  return (
    <article className="course-card">
      <div className="course-cover cover-teal" aria-hidden="true">
        <span className="cover-icon">N</span>
        <span className="course-category">{category || (ar ? "دورة منشورة" : "Published course")}</span>
      </div>
      <div className="course-body">
        <div className="course-meta">
          <span className="status-pill status-published">{ar ? "منشورة" : "Published"}</span>
          {level && <span>{level}</span>}
        </div>
        <h3 className="course-title"><Link href={`/courses/${course.slug}`}><CourseTitle titleEn={course.title_en} titleAr={course.title_ar} /></Link></h3>
        <div className="course-description">
          {hasDescription ? (
            <BilingualText en={course.description_en} ar={course.description_ar} />
          ) : (
            ar ? "لم تُضف نبذة لهذه الدورة بعد." : "No course description has been added yet."
          )}
        </div>
        <div className="course-bottom">
          <span className="course-instructor">Nurse Academy</span>
          <Link className="course-open" href={`/courses/${course.slug}`}>{ar ? "عرض الدورة ←" : "View course →"}</Link>
        </div>
      </div>
    </article>
  );
}
