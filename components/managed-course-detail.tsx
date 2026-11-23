import { PageHero } from "@/components/page-hero";
import type { ManagedCourse } from "@/lib/supabase/types";

export function ManagedCourseDetail({ course }: { course: ManagedCourse }) {
  return (
    <>
      <PageHero
        title={{ ar: course.title_ar, en: course.title_en }}
        description={{ ar: course.description_ar, en: course.description_en }}
        parent={{ href: "/catalog", ar: "الدورات", en: "Courses" }}
      />
      <section className="section section-tight">
        <div className="container managed-course-facts">
          <article className="detail-card"><span className="section-kicker">{course.category_ar || "Nurse Academy"} / {course.category_en || "Nurse Academy"}</span><h2>عن الدورة</h2><p>{course.description_ar || "لم تُضف نبذة لهذه الدورة بعد."}</p><p dir="ltr">{course.description_en || "No course description has been added yet."}</p></article>
          <aside className="detail-card"><h2>معلومات الدورة</h2><p>المستوى: {course.level_ar || "غير محدد"} / {course.level_en || "Not specified"}</p><p>حالة المحتوى: منشور</p></aside>
        </div>
      </section>
    </>
  );
}
