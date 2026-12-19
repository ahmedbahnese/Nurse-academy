import { PageHero } from "@/components/page-hero";
import { CourseContentList } from "@/components/course-navigator";
import { BilingualText } from "@/components/bilingual-text";
import Link from "next/link";
import type { CourseNav } from "@/lib/course-nav";
import type { ManagedCourse } from "@/lib/supabase/types";
import { enrollCourseAction } from "@/app/courses/actions";

type PublishedExam = { id: string; title_ar: string; title_en: string; duration_minutes: number | null; pass_percent: number };
type PublishedAssignment = { id: string; title_ar: string; title_en: string; due_at: string | null; allow_resubmission: boolean };
type MyAssignmentSubmission = { id: string; assignment_id: string; attempt_number: number; status: string; grade: number | null; submitted_at: string };
type EnrollmentState = { isSignedIn: boolean; isStudent: boolean; isEnrolled: boolean };
/** Publishing academy (Batch 18) — null until the course is linked to one. */
type CourseAcademy = { slug: string; name_ar: string; name_en: string };

const enrollNotices: Record<string, { ar: string; en: string }> = {
  done: { ar: "تم تسجيلك في الدورة بنجاح. يمكنك متابعة التعلم الآن.", en: "You are now enrolled. You can start learning right away." },
  already: { ar: "أنت مسجل في هذه الدورة بالفعل.", en: "You are already enrolled in this course." },
  "student-only": { ar: "التسجيل في الدورات متاح لحسابات الطلاب فقط.", en: "Course enrollment is available for student accounts only." },
  "not-published": { ar: "هذه الدورة غير منشورة حاليًا، فلا يمكن التسجيل فيها.", en: "This course is not published, so enrollment is unavailable." },
  blocked: { ar: "تعذر إكمال التسجيل: صلاحية التسجيل الذاتي غير مفعّلة بعد في قاعدة البيانات. تواصل مع إدارة المنصة.", en: "Enrollment could not be completed: the self-enrollment permission is not active yet. Please contact the platform administrators." },
  error: { ar: "تعذر إكمال التسجيل. حاول مرة أخرى لاحقًا.", en: "Enrollment could not be completed. Please try again later." }
};

export function ManagedCourseDetail({ course, academy = null, exams = [], assignments = [], assignmentSubmissions = [], enrollment = { isSignedIn: false, isStudent: false, isEnrolled: false }, firstLessonSlug = null, enrollStatus = "", nav = null }: { course: ManagedCourse; academy?: CourseAcademy | null; exams?: PublishedExam[]; assignments?: PublishedAssignment[]; assignmentSubmissions?: MyAssignmentSubmission[]; enrollment?: EnrollmentState; firstLessonSlug?: string | null; enrollStatus?: string; nav?: CourseNav | null }) {
  const notice = enrollNotices[enrollStatus];
  const continueHref = firstLessonSlug ? `/courses/${course.slug}/lessons/${firstLessonSlug}` : "/dashboard";
  const latestSubmissionByAssignment = new Map<string, MyAssignmentSubmission>();
  for (const row of assignmentSubmissions) {
    const existing = latestSubmissionByAssignment.get(row.assignment_id);
    if (!existing || row.attempt_number > existing.attempt_number) latestSubmissionByAssignment.set(row.assignment_id, row);
  }
  const formatDue = (value: string | null) => {
    if (!value) return "بدون موعد نهائي";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "بدون موعد نهائي" : date.toLocaleString("ar", { dateStyle: "medium", timeStyle: "short" });
  };
  return (
    <>
      <PageHero
        title={{ ar: course.title_ar, en: course.title_en }}
        description={{ ar: course.description_ar, en: course.description_en }}
        parent={{ href: "/catalog", ar: "الدورات", en: "Courses" }}
        bilingual
      />
      <section className="section section-tight">
        <div className="container">
          {academy && (academy.name_en || academy.name_ar) && (
            <p className="course-academy-line">
              <span>منشورة عن طريق</span>
              <Link href={`/academies/${academy.slug}`}>
                <BilingualText en={academy.name_en} ar={academy.name_ar} layout="inline" />
              </Link>
              <span dir="ltr">Published by</span>
            </p>
          )}
          <div className="managed-course-facts">
          <article className="detail-card"><span className="section-kicker">{course.category_en || "Nurse Academy"} / {course.category_ar || "Nurse Academy"}</span><h2>عن الدورة</h2>{course.description_en.trim() || course.description_ar.trim() ? <p><BilingualText en={course.description_en} ar={course.description_ar} /></p> : <><p dir="ltr">No course description has been added yet.</p><p>لم تُضف نبذة لهذه الدورة بعد.</p></>}</article>
          <aside className="detail-card"><h2>معلومات الدورة</h2><p>المستوى: {course.level_en || "Not specified"} / {course.level_ar || "غير محدد"}</p><p>حالة المحتوى: منشور</p></aside>
          </div>
        </div>
      </section>
      <section className="section section-tight" id="enroll">
        <div className="container">
          <div className="detail-card course-enroll-card">
            <h2>التسجيل في الدورة</h2>
            {notice && <p className="form-message" role="status">{notice.ar}<br /><span dir="ltr">{notice.en}</span></p>}
            {enrollment.isEnrolled ? (
              <>
                <p>أنت مسجل في هذه الدورة.</p>
                <p dir="ltr">You are enrolled in this course.</p>
                <div className="course-enroll-actions">
                  <Link className="button button-primary" href={continueHref}>متابعة التعلم</Link>
                  <Link className="button button-secondary" href="/dashboard">لوحة الطالب</Link>
                </div>
              </>
            ) : enrollment.isStudent ? (
              <>
                <p>سجّل في الدورة للوصول إلى دروسها ومواردها وامتحاناتها.</p>
                <p dir="ltr">Enroll to access the lessons, resources, and exams of this course.</p>
                <form action={enrollCourseAction} className="course-enroll-actions">
                  <input type="hidden" name="course_slug" value={course.slug} />
                  <button className="button button-primary" type="submit">التسجيل في الدورة</button>
                </form>
              </>
            ) : enrollment.isSignedIn ? (
              <>
                <p>التسجيل في الدورات متاح لحسابات الطلاب فقط.</p>
                <p dir="ltr">Course enrollment is available for student accounts only.</p>
              </>
            ) : (
              <>
                <p>سجّل الدخول بحساب طالب للتسجيل في هذه الدورة.</p>
                <p dir="ltr">Sign in with a student account to enroll in this course.</p>
                <div className="course-enroll-actions">
                  <Link className="button button-primary" href={`/login?next=${encodeURIComponent(`/courses/${course.slug}`)}`}>تسجيل الدخول للتسجيل</Link>
                </div>
              </>
            )}
          </div>
        </div>
      </section>
      {nav && nav.totalLessons > 0 && (
        <section className="section section-tight">
          <div className="container">
            <div className="section-heading">
              <div>
                <span className="section-kicker">CONTENT</span>
                <h2>محتوى الدورة</h2>
                <p>
                  {enrollment.isEnrolled
                    ? "اختر أي درس لفتحه مباشرة — واللي خلصته بيظهر جنبه علامة ✓."
                    : "القائمة كاملة ظاهرة قبل التسجيل — سجّل في الدورة لفتح الدروس والاختبارات."}
                </p>
              </div>
            </div>
            <div className="course-content-list">
              <CourseContentList courseSlug={course.slug} nav={nav} ar locked={!enrollment.isEnrolled} showProgress={enrollment.isEnrolled} />
            </div>
          </div>
        </section>
      )}
      {exams.length > 0 && <section className="section section-tight course-exams-section"><div className="container"><div className="section-heading"><div><span className="section-kicker">ASSESSMENT</span><h2>الامتحانات المنشورة</h2><p>ابدأ الامتحان من حسابك بعد التسجيل في الدورة.</p></div></div><div className="course-exams-grid">{exams.map((exam) => <article className="detail-card course-exam-card" key={exam.id}><h3><BilingualText en={exam.title_en} ar={exam.title_ar} /></h3><small>درجة النجاح: {exam.pass_percent}٪ من الدرجة{exam.duration_minutes ? ` · المدة: ${exam.duration_minutes} دقيقة` : ""}</small><Link className="button button-secondary button-small" href={`/courses/${course.slug}/exams/${exam.id}`}>عرض الامتحان</Link></article>)}</div></div></section>}
      {assignments.length > 0 && <section className="section section-tight course-exams-section"><div className="container"><div className="section-heading"><div><span className="section-kicker">ASSIGNMENTS</span><h2>الواجبات المنشورة</h2><p>{enrollment.isEnrolled ? "سلّم إجابتك النصية لكل واجب، وتابع حالة التصحيح والدرجة." : "سجّل في الدورة لتسليم الواجبات ومتابعة تصحيحها."}</p></div></div><div className="course-exams-grid">{assignments.map((assignment) => { const latest = latestSubmissionByAssignment.get(assignment.id); return <article className="detail-card course-exam-card" key={assignment.id}><h3><BilingualText en={assignment.title_en} ar={assignment.title_ar} /></h3><small>موعد التسليم: {formatDue(assignment.due_at)}{assignment.allow_resubmission ? " · إعادة التسليم مسموحة" : ""}</small>{latest ? <small>{latest.status === "graded" ? `تم التصحيح — الدرجة: ${latest.grade ?? "—"}` : `مُسلَّمة (المحاولة ${latest.attempt_number}) — بانتظار التصحيح`}</small> : <small>لم تُسلَّم بعد</small>}{enrollment.isEnrolled ? <Link className="button button-secondary button-small" href={`/courses/${course.slug}/assignments/${assignment.id}`}>{latest ? "عرض الواجب وتسليماتك" : "عرض الواجب وتسليمه"}</Link> : <small>التسليم متاح بعد التسجيل في الدورة.</small>}</article>; })}</div></div></section>}
    </>
  );
}
