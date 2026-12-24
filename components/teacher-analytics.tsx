"use client";

import { useState, type ReactNode } from "react";
import { FloatingWindow, FloatingWindowEmpty, FloatingWindowList, FloatingWindowRow } from "@/components/floating-window";
import type { TeacherAnalyticsData } from "@/lib/instructor-analytics";
import styles from "./teacher-analytics.module.css";

type Locale = "ar" | "en";
type AnalyticsCourse = { id: string; title_ar: string; title_en: string };
type WindowKind = "pass-rate" | "attempts" | "queue" | "enrollments" | null;
type IconName = "chart" | "check" | "assignment" | "users";

function Icon({ name, size = 17 }: { name: IconName; size?: number }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  const paths: Record<IconName, ReactNode> = {
    chart: (<><path d="M4 19V5M4 19h17" /><path d="m7 15 4-4 3 2 6-7" /><path d="M17 6h3v3" /></>),
    check: <path d="m5 12 4 4L19 6" />,
    assignment: (<><path d="M8 4h11v17H5V7z" /><path d="M8 4V2h7v2M8 10h8M8 14h8M8 18h5" /></>),
    users: (<><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.8-3.2 3.4-5 6.5-5s5.7 1.8 6.5 5" /><circle cx="17" cy="9" r="2.5" /><path d="M16 15.2c2.6.3 4.7 1.8 5.5 4.3" /></>)
  };
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" {...common}>{paths[name]}</svg>;
}

function formatDate(value: string | null, locale: Locale) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(locale === "ar" ? "ar" : "en", { year: "numeric", month: "short", day: "numeric" }).format(date);
}

/**
 * Teacher analytics section for the instructor dashboard.
 *
 * Every number comes from real queries in lib/instructor-analytics.ts
 * (graded exam attempts, assignment submissions, enrollments and lesson
 * progress for the teacher's own courses). Enrollments and completion are
 * readable since staged migration 20261130090000 added the manager-read
 * policies course_enrollments_manager_read / learning_progress_manager_read
 * (gated by private.can_manage_course()); a failed enrollment or progress
 * query shows as unavailable, never as zero. Completion means a student
 * finished every published lesson of the course (completed_at set or
 * progress_percent >= 100) or their enrollment is marked completed. No
 * student names appear anywhere: profiles are readable by the owner or an
 * admin only, so drill-downs list courses with counts, never students.
 */
export function TeacherAnalytics({ analytics, courses, locale }: { analytics: TeacherAnalyticsData; courses: AnalyticsCourse[]; locale: Locale }) {
  const en = locale === "en";
  const [activeWindow, setActiveWindow] = useState<WindowKind>(null);

  const examsError = analytics.loadError.exams || analytics.loadError.attempts;
  const queueError = analytics.loadError.assignments || analytics.loadError.submissions;
  const enrollmentsError = analytics.loadError.enrollments || analytics.loadError.progress;
  const passRateLabel = analytics.passRate === null ? "—" : `${analytics.passRate}%`;
  const completionLabel = analytics.completionRate === null ? "—" : `${analytics.completionRate}%`;
  const courseTitle = (courseId: string) => {
    const course = courses.find((item) => item.id === courseId);
    if (!course) return "—";
    return en ? course.title_en : course.title_ar;
  };

  const sortedExams = [...analytics.exams].sort((a, b) =>
    courseTitle(a.courseId).localeCompare(courseTitle(b.courseId), en ? "en" : "ar") ||
    (en ? a.titleEn : a.titleAr).localeCompare(en ? b.titleEn : b.titleAr, en ? "en" : "ar"));

  return (
    <section className={styles.section} id="instructor-analytics" aria-labelledby="instructor-analytics-title">
      <div className="student-section-header"><div><span className="student-overline">{en ? "STUDENT ANALYTICS" : "تحليلات الطلاب"}</span><h2 id="instructor-analytics-title">{en ? "Student analytics" : "تحليلات الطلاب"}</h2></div></div>

      <div className={styles.grid} role="group" aria-label={en ? "Teaching analytics" : "تحليلات التدريس"}>
        <button type="button" className="student-stat-card student-stat-lavender" onClick={() => setActiveWindow("pass-rate")} disabled={examsError} aria-label={en ? `Exam pass rate: ${passRateLabel} — view details` : `نسبة النجاح في الامتحانات: ${passRateLabel} — عرض التفاصيل`}>
          <span className="student-stat-icon"><Icon name="chart" size={16} /></span>
          <strong>{examsError ? "—" : passRateLabel}</strong>
          <small>{en ? "Exam pass rate" : "نسبة النجاح في الامتحانات"}</small>
          {examsError
            ? <span className="student-stat-footnote">{en ? "Could not load exam data" : "تعذّر تحميل بيانات الامتحانات"}</span>
            : <span className="student-stat-hint">{en ? "View details" : "عرض التفاصيل"}</span>}
        </button>

        <button type="button" className="student-stat-card student-stat-mint" onClick={() => setActiveWindow("attempts")} disabled={examsError} aria-label={en ? `Graded attempts: ${analytics.totals.graded} — view details` : `المحاولات المصححة: ${analytics.totals.graded} — عرض التفاصيل`}>
          <span className="student-stat-icon"><Icon name="check" size={16} /></span>
          <strong>{examsError ? "—" : analytics.totals.graded}</strong>
          <small>{en ? "Graded attempts" : "المحاولات المصححة"}</small>
          {examsError
            ? <span className="student-stat-footnote">{en ? "Could not load exam data" : "تعذّر تحميل بيانات الامتحانات"}</span>
            : <span className="student-stat-hint">{en ? `${analytics.totals.passed} passed · ${analytics.totals.totalAttempts} started` : `${analytics.totals.passed} ناجحة · ${analytics.totals.totalAttempts} بدأت`}</span>}
        </button>

        <button type="button" className="student-stat-card student-stat-yellow" onClick={() => setActiveWindow("queue")} disabled={queueError} aria-label={en ? `Grading queue: ${analytics.totals.ungraded} — view details` : `قائمة انتظار التصحيح: ${analytics.totals.ungraded} — عرض التفاصيل`}>
          <span className="student-stat-icon"><Icon name="assignment" size={16} /></span>
          <strong>{queueError ? "—" : analytics.totals.ungraded}</strong>
          <small>{en ? "Grading queue" : "قائمة انتظار التصحيح"}</small>
          {queueError
            ? <span className="student-stat-footnote">{en ? "Could not load submissions" : "تعذّر تحميل التسليمات"}</span>
            : (analytics.totals.ungraded === 0
              ? <span className="student-stat-footnote">{en ? "No submissions awaiting grading" : "لا توجد تسليمات بانتظار التصحيح"}</span>
              : <span className="student-stat-hint">{en ? "View details" : "عرض التفاصيل"}</span>)}
        </button>

        <button type="button" className="student-stat-card student-stat-pink" onClick={() => setActiveWindow("enrollments")} disabled={enrollmentsError} aria-label={en ? `Enrollments: ${analytics.totals.enrolled}, completion ${completionLabel} — view details` : `التسجيلات: ${analytics.totals.enrolled}، الإكمال ${completionLabel} — عرض التفاصيل`}>
          <span className="student-stat-icon"><Icon name="users" size={16} /></span>
          <strong>{enrollmentsError ? "—" : analytics.totals.enrolled}</strong>
          <small>{en ? "Enrollments & completion" : "التسجيلات والإكمال"}</small>
          {enrollmentsError
            ? <span className="student-stat-footnote">{en ? "Could not load enrollment data" : "تعذّر تحميل بيانات التسجيل"}</span>
            : (analytics.totals.enrolled === 0
              ? <span className="student-stat-footnote">{en ? "No enrollments yet" : "لا توجد تسجيلات بعد"}</span>
              : <span className="student-stat-hint">{en ? `${analytics.totals.completed} completed · ${completionLabel} — View details` : `${analytics.totals.completed} أكملوا · ${completionLabel} — عرض التفاصيل`}</span>)}
        </button>
      </div>

      <p className="student-data-note">{en ? "Figures come from real records in your own courses — graded exam attempts, assignment submissions, enrollments and lesson completion." : "الأرقام من سجلات فعلية في دوراتك — المحاولات المصححة في الامتحانات، وتسليمات الواجبات، والتسجيلات، وإكمال الدروس."}</p>

      {activeWindow === "pass-rate" && (
        <FloatingWindow dir={en ? "ltr" : "rtl"} title={en ? `Exam pass rate (${passRateLabel})` : `نسبة النجاح في الامتحانات (${passRateLabel})`} onClose={() => setActiveWindow(null)} closeLabel={en ? "Close" : "إغلاق"}>
          <p className={styles.windowNote}>{en ? "Passed means a graded attempt scored at or above the exam's pass mark. Student names are not shown: profiles are readable by the owner or an admin only." : "الناجح هو محاولة مصححة بدرجة تساوي حد النجاح في الامتحان أو تتجاوزه. لا تظهر أسماء الطلاب: الملفات الشخصية متاحة لصاحبها أو للمدير فقط."}</p>
          {analytics.exams.length === 0 ? (
            <FloatingWindowEmpty>{en ? "No exams in your courses yet." : "لا توجد امتحانات في دوراتك بعد."}</FloatingWindowEmpty>
          ) : (
            <FloatingWindowList>
              {sortedExams.map((exam) => {
                const title = en ? exam.titleEn : exam.titleAr;
                const rate = exam.graded === 0 ? null : Math.round((exam.passed / exam.graded) * 100);
                const meta = exam.graded === 0
                  ? (en ? `${courseTitle(exam.courseId)} · No graded attempts yet` : `${courseTitle(exam.courseId)} · لا توجد محاولات مصححة بعد`)
                  : (en ? `${courseTitle(exam.courseId)} · ${exam.passed}/${exam.graded} passed · ${rate}%` : `${courseTitle(exam.courseId)} · ${exam.passed}/${exam.graded} ناجحة · ${rate}%`);
                return <FloatingWindowRow key={exam.examId} title={title} meta={meta} href={`/dashboard/instructor/courses/${exam.courseId}`} onNavigate={() => setActiveWindow(null)} />;
              })}
            </FloatingWindowList>
          )}
        </FloatingWindow>
      )}

      {activeWindow === "attempts" && (
        <FloatingWindow dir={en ? "ltr" : "rtl"} title={en ? "Attempts by course" : "المحاولات حسب الدورة"} onClose={() => setActiveWindow(null)} closeLabel={en ? "Close" : "إغلاق"}>
          <p className={styles.windowNote}>{en ? "Graded attempts per course, from real exam records. Courses with no graded attempts yet are listed with no figures." : "المحاولات المصححة في كل دورة، من سجلات الامتحانات الفعلية. الدورات التي بلا محاولات مصححة بعد تُعرض بلا أرقام."}</p>
          {courses.length === 0 ? (
            <FloatingWindowEmpty>{en ? "No courses assigned yet." : "لا توجد دورات مسندة بعد."}</FloatingWindowEmpty>
          ) : (
            <FloatingWindowList>
              {courses.map((course) => {
                const row = analytics.courses.find((item) => item.courseId === course.id);
                const graded = row?.graded ?? 0;
                const passed = row?.passed ?? 0;
                const totalAttempts = row?.totalAttempts ?? 0;
                const rate = graded === 0 ? null : Math.round((passed / graded) * 100);
                const title = en ? course.title_en : course.title_ar;
                const meta = graded === 0
                  ? (en ? `No graded attempts yet · ${totalAttempts} started` : `لا توجد محاولات مصححة بعد · ${totalAttempts} بدأت`)
                  : (en ? `${graded} graded · ${passed} passed · ${rate}%` : `${graded} مصححة · ${passed} ناجحة · ${rate}%`);
                return <FloatingWindowRow key={course.id} title={title} meta={meta} href={`/dashboard/instructor/courses/${course.id}`} onNavigate={() => setActiveWindow(null)} />;
              })}
            </FloatingWindowList>
          )}
        </FloatingWindow>
      )}

      {activeWindow === "enrollments" && (
        <FloatingWindow dir={en ? "ltr" : "rtl"} title={en ? `Enrollments & completion (${analytics.totals.enrolled})` : `التسجيلات والإكمال (${analytics.totals.enrolled})`} onClose={() => setActiveWindow(null)} closeLabel={en ? "Close" : "إغلاق"}>
          <p className={styles.windowNote}>{en ? "Enrolled students per course and how many completed it. Completed means a student finished every published lesson (or their enrollment is marked completed). Counts only — student names are never shown." : "الطلاب المسجلون في كل دورة وعدد من أكملها. «أكمل» تعني أن الطالب أنهى كل دروس الدورة المنشورة (أو أن تسجيله مكتمل). أعداد فقط — لا تظهر أسماء الطلاب أبدًا."}</p>
          {courses.length === 0 ? (
            <FloatingWindowEmpty>{en ? "No courses assigned yet." : "لا توجد دورات مسندة بعد."}</FloatingWindowEmpty>
          ) : (
            <FloatingWindowList>
              {courses.map((course) => {
                const row = analytics.courses.find((item) => item.courseId === course.id);
                const enrolled = row?.enrolled ?? 0;
                const completed = row?.completed ?? 0;
                const rate = row?.completionRate ?? null;
                const totalLessons = row?.totalLessons ?? 0;
                const title = en ? course.title_en : course.title_ar;
                const meta = enrolled === 0
                  ? (en ? `No enrollments yet · ${totalLessons} published lessons` : `لا توجد تسجيلات بعد · ${totalLessons} دروس منشورة`)
                  : (en ? `${enrolled} enrolled · ${completed} completed · ${rate}% · ${totalLessons} published lessons` : `${enrolled} مسجلون · ${completed} أكملوا · ${rate}% · ${totalLessons} دروس منشورة`);
                return <FloatingWindowRow key={course.id} title={title} meta={meta} href={`/dashboard/instructor/courses/${course.id}`} onNavigate={() => setActiveWindow(null)} />;
              })}
            </FloatingWindowList>
          )}
        </FloatingWindow>
      )}

      {activeWindow === "queue" && (
        <FloatingWindow dir={en ? "ltr" : "rtl"} title={en ? `Grading queue (${analytics.totals.ungraded})` : `قائمة انتظار التصحيح (${analytics.totals.ungraded})`} onClose={() => setActiveWindow(null)} closeLabel={en ? "Close" : "إغلاق"}>
          <p className={styles.windowNote}>{en ? "Submissions with no grade yet, grouped by assignment. Student names are not shown: profiles are readable by the owner or an admin only. Grade these from the assignment grading page in the course builder." : "التسليمات التي بلا درجة بعد، مجمّعة حسب الواجب. لا تظهر أسماء الطلاب: الملفات الشخصية متاحة لصاحبها أو للمدير فقط. صحّحها من صفحة تصحيح الواجبات في منشئ الدورة."}</p>
          {analytics.queue.length === 0 ? (
            <FloatingWindowEmpty>
              {analytics.totals.assignments === 0
                ? (en ? "No assignments in your courses yet." : "لا توجد واجبات في دوراتك بعد.")
                : (en ? "No submissions are awaiting grading." : "لا توجد تسليمات بانتظار التصحيح.")}
            </FloatingWindowEmpty>
          ) : (
            <FloatingWindowList>
              {analytics.queue.map((row) => {
                const title = en ? row.titleEn : row.titleAr;
                const meta = en
                  ? `${courseTitle(row.courseId)} · ${row.ungraded} awaiting grading · oldest ${formatDate(row.oldestSubmittedAt, locale)}`
                  : `${courseTitle(row.courseId)} · ${row.ungraded} بانتظار التصحيح · الأقدم ${formatDate(row.oldestSubmittedAt, locale)}`;
                return <FloatingWindowRow key={row.assignmentId} title={title} meta={meta} href={`/dashboard/instructor/courses/${row.courseId}/assignments`} onNavigate={() => setActiveWindow(null)} />;
              })}
            </FloatingWindowList>
          )}
        </FloatingWindow>
      )}
    </section>
  );
}
