"use client";

import { useState } from "react";
import { MAX_ANSWER_CHARS } from "@/lib/assignments";
import { submitAssignmentAction } from "@/app/assignments/actions";
import styles from "./assignment-submit-form.module.css";

/**
 * Text-answer form for one assignment. Text-only: there is no file upload
 * for assignments (the submit_assignment RPC accepts text only).
 * The textarea enforces 1–20000 chars client-side as a hint; the RPC
 * enforces it server-side and its errors are shown by the page.
 */
export function AssignmentSubmitForm({
  slug,
  assignmentId,
  dueAt,
  alreadySubmitted,
  allowResubmission,
  initialAnswer = ""
}: {
  slug: string;
  assignmentId: string;
  /** ISO deadline string, or null when the assignment has no deadline. */
  dueAt: string | null;
  /** Whether this student has already submitted this assignment. */
  alreadySubmitted: boolean;
  /** Whether the assignment allows resubmission. */
  allowResubmission: boolean;
  initialAnswer?: string;
}) {
  const [answer, setAnswer] = useState(initialAnswer);
  // The deadline is a point-in-time fact: read the clock once, in a lazy
  // initializer (runs once per mount, not on every render), instead of
  // calling Date.now() during render. The submit RPC enforces the deadline
  // server-side; this only decides the upfront disabled state and the
  // explanation shown, exactly as the page computed it before.
  const [deadlinePassed] = useState(() => Boolean(dueAt) && new Date(dueAt as string).getTime() < Date.now());
  // A resubmission is allowed only when the assignment allows it; the
  // first submission is always allowed.
  const canSubmit = !deadlinePassed && (!alreadySubmitted || allowResubmission);
  const disabledReason = deadlinePassed
    ? "انتهى موعد تسليم هذا الواجب."
    : alreadySubmitted && !allowResubmission
      ? "لقد سلّمت هذا الواجب بالفعل، وإعادة التسليم غير مسموحة له."
      : null;
  const remaining = MAX_ANSWER_CHARS - answer.length;
  const empty = answer.trim().length === 0;

  return (
    <form action={submitAssignmentAction} className={styles.form}>
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="assignment_id" value={assignmentId} />
      {disabledReason ? (
        <p className={styles.disabledNote} role="status">{disabledReason}</p>
      ) : null}
      <label className={styles.field}>
        إجابتك النصية
        <textarea
          name="text_answer"
          rows={10}
          required
          minLength={1}
          maxLength={MAX_ANSWER_CHARS}
          value={answer}
          onChange={(event) => setAnswer(event.target.value)}
          disabled={!canSubmit}
          placeholder="اكتب إجابتك هنا… (نص فقط، بدون رفع ملفات)"
        />
      </label>
      <div className={styles.meta}>
        <span>{answer.length.toLocaleString("ar")} / {MAX_ANSWER_CHARS.toLocaleString("ar")} حرفًا</span>
        <span>{remaining < 0 ? "تجاوزت الحد المسموح" : `متبقٍ ${remaining.toLocaleString("ar")} حرفًا`}</span>
      </div>
      <p className={styles.hint}>
        تُسلَّم الإجابة نصًا فقط؛ لا يوجد رفع ملفات للواجبات. بعد التسليم تظهر حالتك «مُسلَّمة» حتى يصححها المدرّس.
      </p>
      <button type="submit" className="button button-primary" disabled={!canSubmit || empty}>
        {canSubmit ? "تسليم الإجابة" : "التسليم غير متاح"}
      </button>
    </form>
  );
}
