"use client";

import { useMemo, useState } from "react";
import { FloatingWindow, FloatingWindowActions } from "@/components/floating-window";
import { gradeEssayAnswerAction } from "@/app/exams/grading-actions";
import styles from "./essay-grading-list.module.css";

/** One submitted essay answer, as returned by the SECURITY DEFINER RPC
 *  public.list_essay_answers_for_grading() (staged migration
 *  20261130030000_grade_essay). manual_score is null until a teacher
 *  grades the answer; answer_text is the student's own submitted text. */
export type EssayAnswerRow = {
  attempt_id: string;
  attempt_number: number;
  exam_id: string;
  exam_title_ar: string;
  question_id: string;
  prompt_ar: string;
  prompt_en: string;
  points: number;
  student_id: string;
  student_name: string;
  student_email: string | null;
  answer_text: string | null;
  manual_score: number | null;
  manual_feedback: string | null;
  manual_graded_at: string | null;
  attempt_score_percent: number | null;
  submitted_at: string | null;
};

type Filter = "all" | "ungraded" | "graded";

function formatDate(value: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("ar", { dateStyle: "medium", timeStyle: "short" });
}

export function EssayGradingList({
  items,
  courseId,
  dir
}: {
  items: EssayAnswerRow[];
  courseId: string;
  dir: "rtl" | "ltr";
}) {
  const [filter, setFilter] = useState<Filter>("ungraded");
  const [selected, setSelected] = useState<EssayAnswerRow | null>(null);

  const counts = useMemo(
    () => ({
      all: items.length,
      ungraded: items.filter((item) => item.manual_score === null).length,
      graded: items.filter((item) => item.manual_score !== null).length
    }),
    [items]
  );

  const visible = useMemo(() => {
    if (filter === "ungraded") return items.filter((item) => item.manual_score === null);
    if (filter === "graded") return items.filter((item) => item.manual_score !== null);
    return items;
  }, [items, filter]);

  const filters: { id: Filter; label: string; count: number }[] = [
    { id: "ungraded", label: "بانتظار التصحيح", count: counts.ungraded },
    { id: "graded", label: "تم تصحيحها", count: counts.graded },
    { id: "all", label: "الكل", count: counts.all }
  ];

  return (
    <>
      <div className={styles.filters} role="group" aria-label="تصفية الإجابات">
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
          <h2>{filter === "ungraded" ? "لا توجد إجابات مقالية بانتظار التصحيح" : "لا توجد إجابات هنا بعد"}</h2>
          <p>
            {filter === "ungraded"
              ? "عندما يسلّم طالب امتحانًا فيه سؤال مقالي ستظهر إجابته هنا لتصحيحها."
              : "ستظهر الإجابات المقالية المسلَّمة في هذه القائمة."}
          </p>
        </div>
      ) : (
        <div className={styles.list}>
          {visible.map((item) => {
            const graded = item.manual_score !== null;
            return (
              <article className={styles.card} key={`${item.attempt_id}:${item.question_id}`}>
                <div className={styles.cardHeader}>
                  <div>
                    <strong className={styles.studentName}>{item.student_name || "طالب"}</strong>
                    {item.student_email ? <span className={styles.studentEmail}>{item.student_email}</span> : null}
                    <span className={styles.examTitle}>
                      {item.exam_title_ar} · المحاولة {item.attempt_number} · سلّم {formatDate(item.submitted_at)}
                    </span>
                  </div>
                  <span className={graded ? styles.badgeGraded : styles.badgePending}>
                    {graded ? `تم التصحيح: ${item.manual_score} / ${item.points}` : "بانتظار التصحيح"}
                  </span>
                </div>
                <p className={styles.prompt}>{item.prompt_ar}</p>
                <p className={styles.answerExcerpt}>{item.answer_text?.trim() ? item.answer_text : "— لم يكتب الطالب إجابة —"}</p>
                <div className={styles.cardFooter}>
                  <span>
                    {item.attempt_score_percent !== null ? `نتيجة المحاولة الحالية: ${item.attempt_score_percent}%` : "نتيجة المحاولة غير محسوبة بعد"}
                    {graded && item.manual_graded_at ? ` · صُححت ${formatDate(item.manual_graded_at)}` : ""}
                  </span>
                  <button type="button" className="button button-secondary button-small" onClick={() => setSelected(item)}>
                    {graded ? "مراجعة الدرجة" : "تصحيح"}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {selected ? (
        <FloatingWindow title={selected.prompt_ar} onClose={() => setSelected(null)} width={640} dir={dir} closeLabel="إغلاق">
          <div className={styles.windowMeta}>
            <span>{selected.student_name || "طالب"}{selected.student_email ? ` · ${selected.student_email}` : ""}</span>
            <span>{selected.exam_title_ar} · المحاولة {selected.attempt_number}</span>
            <span>درجة السؤال: {selected.points} · نتيجة المحاولة الحالية: {selected.attempt_score_percent ?? "—"}%</span>
          </div>
          <h3 className={styles.windowHeading}>إجابة الطالب</h3>
          <p className={styles.windowAnswer}>{selected.answer_text?.trim() ? selected.answer_text : "— لم يكتب الطالب إجابة —"}</p>
          <form action={gradeEssayAnswerAction} className={styles.form}>
            <input type="hidden" name="course_id" value={courseId} />
            <input type="hidden" name="attempt_id" value={selected.attempt_id} />
            <input type="hidden" name="question_id" value={selected.question_id} />
            <label className={styles.field}>
              الدرجة (من {selected.points})
              <input
                name="score"
                type="number"
                min="0"
                max={selected.points}
                step="0.1"
                required
                defaultValue={selected.manual_score ?? ""}
                placeholder={`0 – ${selected.points}`}
              />
            </label>
            <label className={styles.field}>
              ملاحظات للطالب
              <textarea name="feedback" maxLength={5000} rows={4} defaultValue={selected.manual_feedback ?? ""} placeholder="اختياري — تظهر للطالب مع الدرجة" />
            </label>
            <p className={styles.hint}>
              حفظ الدرجة يعيد حساب نتيجة المحاولة كاملة على الخادم (الأسئلة المصححة تلقائيًا + هذه الإجابة المقالية)، وقد يصدر شهادة إذا تجاوز الطالب نسبة النجاح وأكمل دروس الدورة.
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
