import Link from "next/link";
import type { ManagedCourse } from "@/lib/supabase/types";
import { CourseTitle } from "@/components/course-title";

export function ManagedCourseCard({ course, locale }: { course: ManagedCourse; locale: "ar" | "en" }) {
  const ar = locale === "ar";
  const description = ar ? (course.description_ar || course.description_en) : (course.description_en || course.description_ar);
  const category = ar ? (course.category_ar || course.category_en) : (course.category_en || course.category_ar);
  const level = ar ? (course.level_ar || course.level_en) : (course.level_en || course.level_ar);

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
        <p className="course-description">{description || (ar ? "لم تُضف نبذة لهذه الدورة بعد." : "No course description has been added yet.")}</p>
        <div className="course-bottom">
          <span className="course-instructor">Nurse Academy</span>
          <Link className="course-open" href={`/courses/${course.slug}`}>{ar ? "عرض الدورة ←" : "View course →"}</Link>
        </div>
      </div>
    </article>
  );
}
