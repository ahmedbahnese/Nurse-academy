"use client";

import { useMemo, useState } from "react";
import { FloatingWindow, FloatingWindowActions } from "@/components/floating-window";
import { gradeAssignmentSubmissionAction, returnAssignmentSubmissionAction } from "@/app/dashboard/instructor/assignments/actions";
import styles from "./assignment-grading-list.module.css";

/** One assignment submission, as read from public.assignment_submissions
 *  (submissions_manager_read policy) joined to its assignment and the
 *  student's profile in the server page. grade is null until a teacher
 *  grades it via the grade_assignment_submission RPC; the text answer is
 *  the student's own submitted text (text-only — no file uploads). */
export type AssignmentSubmissionRow = {
  submission_id: string;
  assignment_id: string;
  assignment_title_ar: string;
  assignment_title_en: string;
  /** Maximum grade for the assignment (assignments.max_score, default 100 live); null when unknown. */
  max_score: number | null;
  student_id: string;
  student_name: string;
  student_email: string | null;
  attempt_number: number;
  text_answer: string;
  status: string;
  grade: number | null;
  feedback: string;
  submitted_at: string | null;
  graded_at: string | null;
};

type Filter = "all" | "ungraded" | "graded";

function formatDate(value: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("ar", { dateStyle: "medium", timeStyle: "short" });
}

export function AssignmentGradingList({
  items,
  courseId,
  dir
}: {
  items: AssignmentSubmissionRow[];
  courseId: string;
  dir: "rtl" | "ltr";
}) {
  const [filter, setFilter] = useState<Filter>("ungraded");
  const [selected, setSelected] = useState<AssignmentSubmissionRow | null>(null);
  const [returnTarget, setReturnTarget] = useState<AssignmentSubmissionRow | null>(null);

  const counts = useMemo(
    () => ({
      all: items.length,
      ungraded: items.filter((item) => item.status !== "graded").length,
      graded: items.filter((item) => item.status === "graded").length
    }),
    [items]
  );

  const visible = useMemo(() => {
    if (filter === "ungraded") return items.filter((item) => item.status !== "graded");
    if (filter === "graded") return items.filter((item) => item.status === "graded");
    return items;
  }, [items, filter]);

  const filters: { id: Filter; label: string; count: number }[] = [
    { id: "ungraded", label: "بانتظار التصحيح", count: counts.ungraded },
    { id: "graded", label: "تم تصحيحها", count: counts.graded },
    { id: "all", label: "الكل", count: counts.all }
  ];

  return (
    <>
      <div className={styles.filters} role="group" aria-label="تصفية التسليمات">
        {filters.map((option) => (
          <button
            key={option.id}
            type="button"
            className={`${styles.filterButton}${filter === option.id ? ` ${styles.filterButtonActive}` : ""}`}
            aria-pressed={filter === option.id}
            onClick={() => setFilter(option.id)}
          >
            {option.label} ({option.count})
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="platform-state">
          <h2>{filter === "ungraded" ? "لا توجد تسليمات بانتظار التصحيح" : "لا توجد تسليمات هنا بعد"}</h2>
          <p>
            {filter === "ungraded"
              ? "عندما يسلّم طالب واجبًا ستظهر إجابته النصية هنا لتصحيحها."
              : "ستظهر تسليمات الواجبات في هذه القائمة."}
          </p>
        </div>
      ) : (
        <div className={styles.list}>
          {visible.map((item) => {
            const graded = item.status === "graded";
            const returned = item.status === "returned";
            return (
              <article className={styles.card} key={item.submission_id}>
                <div className={styles.cardHeader}>
                  <div>
                    <strong className={styles.studentName}>{item.student_name || "طالب"}</strong>
                    {item.student_email ? <span className={styles.studentEmail}>{item.student_email}</span> : null}
                    <span className={styles.examTitle}>
                      {item.assignment_title_ar} · المحاولة {item.attempt_number} · سلّم {formatDate(item.submitted_at)}
                    </span>
                  </div>
                  <span className={graded ? styles.badgeGraded : returned ? styles.badgeReturned : styles.badgePending}>
                    {graded
                      ? `تم التصحيح: ${item.grade ?? "—"}${item.max_score !== null ? ` / ${item.max_score}` : ""}`
                      : returned
                        ? "أُعيد للمراجعة"
                        : "بانتظار التصحيح"}
                  </span>
                </div>
                <p className={styles.answerExcerpt}>{item.text_answer?.trim() ? item.text_answer : "— لم يكتب الطالب إجابة —"}</p>
                {graded && item.feedback ? <p className={styles.feedback}>ملاحظاتك: {item.feedback}</p> : null}
                {returned && item.feedback ? <p className={styles.feedback}>أُعيد مع ملاحظة: {item.feedback}</p> : null}
                <div className={styles.cardFooter}>
                  <span>
                    {graded && item.graded_at ? `صُححت ${formatDate(item.graded_at)}` : returned ? "أُعيد للطالب للمراجعة" : "لم تُصحَّح بعد"}
                  </span>
                  <span className={styles.cardActions}>
                    {!graded ? (
                      <button type="button" className="button button-secondary button-small" onClick={() => setReturnTarget(item)}>
                        إرجاع للطالب
                      </button>
                    ) : null}
                    <button type="button" className="button button-secondary button-small" onClick={() => setSelected(item)}>
                      {graded ? "مراجعة الدرجة" : "تصحيح"}
                    </button>
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {returnTarget ? (
        <FloatingWindow title="إرجاع التسليم للطالب" onClose={() => setReturnTarget(null)} width={560} dir={dir} closeLabel="إلغاء">
          <div className={styles.windowMeta}>
            <span>{returnTarget.student_name || "طالب"}{returnTarget.student_email ? ` · ${returnTarget.student_email}` : ""}</span>
            <span>{returnTarget.assignment_title_ar} · المحاولة {returnTarget.attempt_number} · سلّم {formatDate(returnTarget.submitted_at)}</span>
          </div>
          <p className={styles.windowAnswer}>
            سيُعاد هذا التسليم إلى الطالب للمراجعة وإعادة التسليم — ولن تُحفظ له درجة. اكتب ملاحظة توضح له ما الذي يحتاج إلى
            تعديل، وستصله ملاحظة بذلك إن كان نظام الإشعارات مفعّلًا.
          </p>
          <form action={returnAssignmentSubmissionAction} className={styles.form}>
            <input type="hidden" name="course_id" value={courseId} />
            <input type="hidden" name="submission_id" value={returnTarget.submission_id} />
            <label className={styles.field}>
              ملاحظات للطالب
              <textarea name="feedback" maxLength={5000} rows={4} defaultValue={returnTarget.feedback ?? ""} placeholder="مثال: أعد صياغة الفقرة الثانية وأضف مرجعًا" />
            </label>
            <FloatingWindowActions>
              <button type="button" className="button button-secondary" onClick={() => setReturnTarget(null)}>إلغاء</button>
              <button type="submit" className="button button-danger">تأكيد الإرجاع</button>
            </FloatingWindowActions>
          </form>
        </FloatingWindow>
      ) : null}

      {selected ? (
        <FloatingWindow title={selected.assignment_title_ar} onClose={() => setSelected(null)} width={640} dir={dir} closeLabel="إغلاق">
          <div className={styles.windowMeta}>
            <span>{selected.student_name || "طالب"}{selected.student_email ? ` · ${selected.student_email}` : ""}</span>
            <span>{selected.assignment_title_ar} · المحاولة {selected.attempt_number} · سلّم {formatDate(selected.submitted_at)}</span>
          </div>
          <h3 className={styles.windowHeading}>إجابة الطالب (نص فقط)</h3>
          <p className={styles.windowAnswer}>{selected.text_answer?.trim() ? selected.text_answer : "— لم يكتب الطالب إجابة —"}</p>
          <form action={gradeAssignmentSubmissionAction} className={styles.form}>
            <input type="hidden" name="course_id" value={courseId} />
            <input type="hidden" name="submission_id" value={selected.submission_id} />
            <label className={styles.field}>
              الدرجة{selected.max_score !== null ? ` (من ${selected.max_score})` : ""}
              <input
                name="grade"
                type="number"
                min="0"
                max={selected.max_score ?? undefined}
                step="0.1"
                required
                defaultValue={selected.grade ?? ""}
                placeholder={selected.max_score !== null ? `مثال: ${selected.max_score}` : "مثال: 8.5"}
              />
            </label>
            <label className={styles.field}>
              ملاحظات للطالب
              <textarea name="feedback" maxLength={5000} rows={4} defaultValue={selected.feedback ?? ""} placeholder="اختياري — تظهر للطالب مع الدرجة" />
            </label>
            <p className={styles.hint}>
              الدرجة القصوى لهذا الواجب هي {selected.max_score !== null ? selected.max_score : "100 (الافتراضي)"} — أي درجة أكبر
              تُرفض («الدرجة تتجاوز الدرجة القصوى»). بعد الحفظ تُرسَل للطالب ملاحظة بالدرجة إن كان نظام الإشعارات مفعّلًا؛ وإن لم
              يكن مفعّلًا بعد تبقى الدرجة محفوظة وتظهر للطالب في صفحة الواجب.
            </p>
            <FloatingWindowActions>
              <button type="button" className="button button-secondary" onClick={() => setSelected(null)}>إلغاء</button>
              <button type="submit" className="button button-primary">حفظ الدرجة</button>
            </FloatingWindowActions>
          </form>
        </FloatingWindow>
      ) : null}
    </>
  );
}
