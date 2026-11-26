import { PageHero } from "@/components/page-hero";
import Link from "next/link";
import type { ManagedCourse } from "@/lib/supabase/types";

type PublishedExam = { id: string; title_ar: string; title_en: string; duration_minutes: number | null; pass_percent: number };
export function ManagedCourseDetail({ course, exams = [] }: { course: ManagedCourse; exams?: PublishedExam[] }) {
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
      {exams.length > 0 && <section className="section section-tight course-exams-section"><div className="container"><div className="section-heading"><div><span className="section-kicker">ASSESSMENT</span><h2>الامتحانات المنشورة</h2><p>ابدأ الامتحان من حسابك بعد التسجيل في الدورة.</p></div></div><div className="course-exams-grid">{exams.map((exam) => <article className="detail-card course-exam-card" key={exam.id}><h3>{exam.title_ar}</h3><p dir="ltr">{exam.title_en}</p><small>النجاح: {exam.pass_percent}%{exam.duration_minutes ? ` · المدة: ${exam.duration_minutes} دقيقة` : ""}</small><Link className="button button-secondary button-small" href={`/courses/${course.slug}/exams/${exam.id}`}>عرض الامتحان</Link></article>)}</div></div></section>}
    </>
  );
}
