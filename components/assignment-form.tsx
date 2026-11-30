"use client";

import { useRef, useState, type FormEvent } from "react";
import { FloatingWindow, FloatingWindowActions } from "@/components/floating-window";
import styles from "./assignment-form.module.css";

export type AssignmentFormValues = {
  title_ar: string;
  title_en: string;
  instructions_ar: string;
  instructions_en: string;
  /** ISO timestamptz string, or null when no deadline. */
  due_at: string | null;
  allow_resubmission: boolean;
  /** Maximum grade for this assignment (numeric, default 100 live). */
  max_score: number;
  status: "draft" | "published" | "archived";
};

/** Convert a stored ISO date to a datetime-local value (local time). */
function toLocalInput(value: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

const STATUS_OPTIONS = [
  { value: "draft", labelAr: "مسودة", labelEn: "Draft" },
  { value: "published", labelAr: "منشور", labelEn: "Published" },
  { value: "archived", labelAr: "مؤرشف", labelEn: "Archived" }
] as const;

/**
 * Shared assignment create/edit form. The server action is passed in by
 * the page (createAssignmentAction / updateAssignmentAction from
 * app/dashboard/instructor/assignments/actions.ts) so both modes share
 * one form and one validation path.
 *
 * Submitting first opens a FloatingWindow confirmation summarising what
 * will be saved (bilingual titles, status, deadline); confirming submits
 * the same form natively, so the server action's redirect still works.
 * Escape / backdrop / cancel closes the window with nothing saved.
 */
export function AssignmentForm({
  mode,
  action,
  courseId,
  assignmentId,
  initial,
  dir,
  submitLabel
}: {
  mode: "create" | "edit";
  action: (formData: FormData) => Promise<never>;
  courseId: string;
  assignmentId?: string;
  initial: AssignmentFormValues;
  dir: "rtl" | "ltr";
  submitLabel: string;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const confirmedRef = useRef(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [summary, setSummary] = useState<{ titleAr: string; titleEn: string; status: string; due: string; maxScore: string } | null>(null);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    if (confirmedRef.current) return; // Second pass: let the native submit proceed.
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setSummary({
      titleAr: String(formData.get("title_ar") ?? ""),
      titleEn: String(formData.get("title_en") ?? ""),
      status: String(formData.get("status") ?? "draft"),
      due: String(formData.get("due_at") ?? ""),
      maxScore: String(formData.get("max_score") ?? "")
    });
    setConfirmOpen(true);
  }

  function confirmSave() {
    confirmedRef.current = true;
    setConfirmOpen(false);
    formRef.current?.requestSubmit();
  }

  const statusLabel = STATUS_OPTIONS.find((option) => option.value === summary?.status)?.labelAr ?? summary?.status ?? "";

  return (
    <>
      <form ref={formRef} action={action} onSubmit={onSubmit} className={styles.form}>
        <input type="hidden" name="course_id" value={courseId} />
        {assignmentId ? <input type="hidden" name="assignment_id" value={assignmentId} /> : null}

        <label className={styles.field}>
          العنوان بالعربية *
          <input name="title_ar" required maxLength={300} defaultValue={initial.title_ar} placeholder="مثال: تقرير عن العناية بالجروح" />
          <span className={styles.hint}>مطلوب — حتى 300 حرف.</span>
        </label>
        <label className={styles.field}>
          العنوان بالإنجليزية * / Title (English) *
          <input name="title_en" required maxLength={300} defaultValue={initial.title_en} placeholder="Example: Wound care report" dir="ltr" />
          <span className={styles.hint}>Required — up to 300 characters.</span>
        </label>

        <label className={styles.field}>
          التعليمات بالعربية
          <textarea name="instructions_ar" maxLength={10000} rows={5} defaultValue={initial.instructions_ar} placeholder="اختياري — ما المطلوب من الطالب؟" />
        </label>
        <label className={styles.field}>
          التعليمات بالإنجليزية / Instructions (English)
          <textarea name="instructions_en" maxLength={10000} rows={5} defaultValue={initial.instructions_en} placeholder="Optional — what should the student do?" dir="ltr" />
        </label>

        <label className={styles.field}>
          موعد التسليم (اختياري) / Due date (optional)
          <input name="due_at" type="datetime-local" defaultValue={toLocalInput(initial.due_at)} />
          <span className={styles.hint}>اتركه فارغًا إن لم يكن هناك موعد نهائي. إن حددت موعدًا فيجب أن يكون في المستقبل.</span>
        </label>

        <label className={styles.checkboxField}>
          <input name="allow_resubmission" type="checkbox" defaultChecked={initial.allow_resubmission} />
          السماح بإعادة التسليم / Allow resubmission
        </label>

        <label className={styles.field}>
          الدرجة القصوى / Maximum score *
          <input name="max_score" type="number" min="0.1" step="0.1" required defaultValue={initial.max_score} placeholder="100" />
          <span className={styles.hint}>يجب أن تكون أكبر من صفر — الافتراضي 100. تُستخدم كحد أعلى عند التصحيح.</span>
        </label>

        <label className={styles.field}>
          الحالة / Status
          <select name="status" defaultValue={initial.status}>
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.labelAr} · {option.labelEn}
              </option>
            ))}
          </select>
          <span className={styles.hint}>
            {mode === "create"
              ? "المسودة لا تظهر للطلاب؛ «منشور» يظهر للطلاب المسجلين في دورة منشورة فقط."
              : "تغيير الحالة إلى «منشور» يظهر الواجب للطلاب المسجلين في دورة منشورة."}
          </span>
        </label>

        <div className={styles.actions}>
          <button type="submit" className="button button-primary">
            {submitLabel}
          </button>
        </div>
      </form>

      {confirmOpen && summary ? (
        <FloatingWindow
          title={mode === "create" ? "تأكيد إنشاء الواجب" : "تأكيد حفظ التعديلات"}
          onClose={() => setConfirmOpen(false)}
          width={560}
          dir={dir}
          closeLabel="إلغاء"
        >
          <div className={styles.confirmBody}>
            <p>
              <strong>{summary.titleAr || "—"}</strong>
              {summary.titleEn ? <span className={styles.confirmEn}>{summary.titleEn}</span> : null}
            </p>
            <dl className={styles.confirmList}>
              <div>
                <dt>الحالة</dt>
                <dd>{statusLabel}</dd>
              </div>
              <div>
                <dt>الدرجة القصوى</dt>
                <dd>{summary.maxScore || "—"}</dd>
              </div>
              <div>
                <dt>موعد التسليم</dt>
                <dd>{summary.due ? new Date(summary.due).toLocaleString("ar") : "بدون موعد نهائي"}</dd>
              </div>
            </dl>
            <p className={styles.hint}>
              {summary.status === "published"
                ? "سيظهر هذا الواجب للطلاب المسجلين في الدورة فور الحفظ."
                : "لن يظهر هذا الواجب للطلاب حتى يُنشر."}
            </p>
          </div>
          <FloatingWindowActions>
            <button type="button" className="button button-secondary" onClick={() => setConfirmOpen(false)}>
              إلغاء
            </button>
            <button type="button" className="button button-primary" onClick={confirmSave}>
              {mode === "create" ? "تأكيد الإنشاء" : "تأكيد الحفظ"}
            </button>
          </FloatingWindowActions>
        </FloatingWindow>
      ) : null}
    </>
  );
}
