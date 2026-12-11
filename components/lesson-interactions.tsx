// Lesson interactions — Batch 8.
//
// The checklist toggle and the "mark complete" button used to be plain
// forms whose server actions redirected back to the lesson page: every
// click reloaded the whole page from the top, and the tick only appeared
// after the reload. These client islands call the same actions (now
// returning a result object instead of redirecting) with an optimistic
// update, so the checkmark changes the instant you tap it and the page
// never jumps back to the top. A router.refresh() after success pulls the
// fresh server state (exam unlock, navigator progress) while keeping the
// scroll position.

"use client";

import { useOptimistic, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { markLessonCompleteAction, toggleChecklistItemAction } from "@/app/dashboard/actions";
import { BilingualText } from "@/components/bilingual-text";

export type LessonChecklistItem = { id: string; text_ar: string; text_en: string };

export function LessonChecklist({
  courseSlug,
  lessonId,
  lessonSlug,
  items,
  initialDoneIds,
  ar
}: {
  courseSlug: string;
  lessonId: string;
  lessonSlug: string;
  items: LessonChecklistItem[];
  initialDoneIds: readonly string[];
  ar: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [doneIds, setDoneIds] = useOptimistic(new Set(initialDoneIds), (current, itemId: string) => {
    const next = new Set(current);
    if (next.has(itemId)) next.delete(itemId);
    else next.add(itemId);
    return next;
  });
  const [, startTransition] = useTransition();

  function toggle(itemId: string, done: boolean) {
    setError("");
    startTransition(async () => {
      setDoneIds(itemId);
      const data = new FormData();
      data.set("course_slug", courseSlug);
      data.set("lesson_id", lessonId);
      data.set("lesson_slug", lessonSlug);
      data.set("item_id", itemId);
      data.set("done", done ? "true" : "false");
      const result = await toggleChecklistItemAction(data);
      if (!result.ok) {
        setError(ar ? "تعذر حفظ البند. حاول مجددًا." : "Could not save the item. Try again.");
        return;
      }
      router.refresh();
    });
  }

  return (
    <>
      <p>
        {ar
          ? `أكمل كل البنود لفتح اختبار الدرس (${doneIds.size}/${items.length}).`
          : `Complete every item to unlock the lesson test (${doneIds.size}/${items.length}).`}
      </p>
      <ul>
        {items.map((item) => {
          const itemDone = doneIds.has(item.id);
          return (
            <li key={item.id} className={itemDone ? "is-done" : ""}>
              <button
                type="button"
                className="checklist-toggle"
                aria-pressed={itemDone}
                onClick={() => toggle(item.id, !itemDone)}
              >
                {itemDone ? "✓" : "○"}
              </button>
              <span><BilingualText en={item.text_en} ar={item.text_ar} /></span>
            </li>
          );
        })}
      </ul>
      {error && (
        <p className="student-lesson-notice is-error" role="status">
          {error}
        </p>
      )}
    </>
  );
}

export function MarkCompleteButton({
  courseSlug,
  lessonId,
  lessonSlug,
  ar
}: {
  courseSlug: string;
  lessonId: string;
  lessonSlug: string;
  ar: boolean;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  async function onClick() {
    setPending(true);
    setError("");
    const data = new FormData();
    data.set("course_slug", courseSlug);
    data.set("lesson_id", lessonId);
    data.set("lesson_slug", lessonSlug);
    const result = await markLessonCompleteAction(data);
    setPending(false);
    if (!result.ok) {
      setError(
        result.error === "checklist-incomplete"
          ? ar
            ? "أكمل كل بنود قائمة التحقق أولًا."
            : "Complete every checklist item first."
          : ar
            ? "تعذر حفظ التقدم. حاول مجددًا."
            : "Could not save progress. Try again."
      );
      return;
    }
    setDone(true);
    router.refresh();
  }

  if (done) {
    return (
      <span className="student-lesson-completed">
        ✓ {ar ? "أكملت هذا الدرس" : "Lesson completed"}
      </span>
    );
  }
  return (
    <>
      <button type="button" className="student-primary-button" onClick={onClick} disabled={pending}>
        {pending ? (ar ? "جارٍ الحفظ…" : "Saving…") : ar ? "إتمام الدرس وحفظ التقدم" : "Mark complete and save progress"}
      </button>
      {error && (
        <p className="student-lesson-notice is-error" role="status">
          {error}
        </p>
      )}
    </>
  );
}
