// Lesson interactions — Batch 8, hang fix Batch 26.
//
// The checklist toggle and the "mark complete" button used to be plain
// forms whose server actions redirected back to the lesson page: every
// click reloaded the whole page from the top, and the tick only appeared
// after the reload. These client islands call actions returning a result
// object with an optimistic update, so the checkmark changes the instant
// you tap it and the page never jumps back to the top.
//
// Batch 26: a tick no longer ends with router.refresh(). That refresh
// re-rendered the ENTIRE lesson server-side (auth + query wave + RSC
// payload) for one ✓ — ticking a long checklist queued dozens of full
// re-renders and the page felt hung. The committed tick now lives in
// local state, the new count is broadcast to the status chips and the
// course navigator (lib/checklist-progress), and a refresh happens only
// when the tick crosses the complete/incomplete boundary — the exam
// section is server-rendered and must flip between locked and open.
// The page keys this component by lesson id, so local state never
// leaks across lessons.

"use client";

import { useOptimistic, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { markLessonCompleteAction, setAllChecklistItemsAction, toggleChecklistItemAction } from "@/lib/lesson-progress-actions";
import { dispatchChecklistProgress } from "@/lib/checklist-progress";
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
  // Committed ticks (server-confirmed or initial). The optimistic layer
  // shows the tap instantly; on success the tick is committed here so
  // it survives without a page refresh, on failure it simply reverts.
  const [committedIds, setCommittedIds] = useState<ReadonlySet<string>>(() => new Set(initialDoneIds));
  const [doneIds, setDoneIds] = useOptimistic(
    committedIds,
    (current, action: { itemId: string } | { all: boolean }) => {
      if ("all" in action) {
        return action.all ? new Set(items.map((item) => item.id)) : new Set<string>();
      }
      const next = new Set(current);
      if (next.has(action.itemId)) next.delete(action.itemId);
      else next.add(action.itemId);
      return next;
    }
  );
  const [, startTransition] = useTransition();

  function toggle(itemId: string, done: boolean) {
    setError("");
    const total = items.length;
    const nextCount = doneIds.size + (done ? 1 : -1);
    const crossesBoundary = total > 0 && (doneIds.size >= total) !== (nextCount >= total);
    // Chips + navigator update the ✓/count now, not after the server.
    dispatchChecklistProgress({ lessonId, done: nextCount, total });
    startTransition(async () => {
      setDoneIds({ itemId });
      const data = new FormData();
      data.set("course_slug", courseSlug);
      data.set("lesson_id", lessonId);
      data.set("lesson_slug", lessonSlug);
      data.set("item_id", itemId);
      data.set("done", done ? "true" : "false");
      const result = await toggleChecklistItemAction(data);
      if (!result.ok) {
        dispatchChecklistProgress({ lessonId, done: doneIds.size, total });
        setError(ar ? "تعذر حفظ البند. حاول مجددًا." : "Could not save the item. Try again.");
        return;
      }
      setCommittedIds((current) => {
        const next = new Set(current);
        if (done) next.add(itemId);
        else next.delete(itemId);
        return next;
      });
      // Only the boundary tick refreshes: the server-rendered exam
      // section must unlock (or re-lock). Every other tick is done.
      if (crossesBoundary) router.refresh();
    });
  }

  // Batch 28 «تحديد الكل»: one tap ticks (or clears) every item —
  // optimistic instantly, one bulk server upsert, refresh only to
  // flip the exam lock. Direct and reversible, no confirm dialog.
  function setAll(done: boolean) {
    setError("");
    const total = items.length;
    const nextCount = done ? total : 0;
    const crossesBoundary = total > 0 && (doneIds.size >= total) !== done;
    dispatchChecklistProgress({ lessonId, done: nextCount, total });
    startTransition(async () => {
      setDoneIds({ all: done });
      const data = new FormData();
      data.set("course_slug", courseSlug);
      data.set("lesson_id", lessonId);
      data.set("lesson_slug", lessonSlug);
      data.set("done", done ? "true" : "false");
      const result = await setAllChecklistItemsAction(data);
      if (!result.ok) {
        dispatchChecklistProgress({ lessonId, done: committedIds.size, total });
        setError(ar ? "تعذر حفظ التحديد. حاول مجددًا." : "Could not save. Try again.");
        return;
      }
      setCommittedIds(done ? new Set(items.map((item) => item.id)) : new Set());
      if (crossesBoundary) router.refresh();
    });
  }

  const allDone = items.length > 0 && doneIds.size >= items.length;

  return (
    <>
      <div className="checklist-head-row">
        <p>
          {ar
            ? `أكمل كل البنود لفتح اختبار الدرس (${doneIds.size}/${items.length}).`
            : `Complete every item to unlock the lesson test (${doneIds.size}/${items.length}).`}
        </p>
        {items.length > 1 && (
          <button
            type="button"
            className="checklist-select-all"
            aria-pressed={allDone}
            onClick={() => setAll(!allDone)}
          >
            {allDone
              ? ar ? "إلغاء تحديد الكل" : "Clear all"
              : ar ? "تحديد الكل ✓" : "Select all ✓"}
          </button>
        )}
      </div>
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
            ? "أكمل كل بنود قائمة أداء الإجراء أولًا."
            : "Complete every procedure checklist item first."
          : ar
            ? "تعذر حفظ التقدم. حاول مجددًا."
            : "Could not save progress. Try again."
      );
      return;
    }
    // The action revalidates the lesson path, so Next already returns
    // the fresh RSC payload with this response (navigator ✓, footer).
    // Batch 26: no extra router.refresh() on top — that was a second
    // full re-render for the same click.
    setDone(true);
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
