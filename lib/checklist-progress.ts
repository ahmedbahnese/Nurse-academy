// Checklist tick broadcast — Batch 26 (hang fix).
//
// Before, every checklist tick ended with router.refresh(): the whole
// lesson page re-rendered server-side (auth + 7-query wave + full RSC
// payload) for a single ✓, and ticking a 27-item checklist queued 27
// of those behind each other on the phone — a large part of the
// remaining "site hangs" feel. The tick itself was already optimistic.
//
// Now the checklist dispatches this event with the new done count the
// instant the student taps, and the two other surfaces that show the
// count — the lesson status chips and the course navigator — update
// locally. A server refresh happens only when the tick crosses the
// complete/incomplete boundary, because the exam section (locked
// message vs "start the test") is server-rendered and must flip.

export const CHECKLIST_PROGRESS_EVENT = "na-checklist-progress";

export type ChecklistProgressDetail = {
  lessonId: string;
  done: number;
  total: number;
};

export function dispatchChecklistProgress(detail: ChecklistProgressDetail): void {
  try {
    window.dispatchEvent(new CustomEvent<ChecklistProgressDetail>(CHECKLIST_PROGRESS_EVENT, { detail }));
  } catch {
    // Non-browser or blocked: the next navigation shows server truth.
  }
}

/** Subscribe to tick broadcasts; returns the unsubscribe function. */
export function onChecklistProgress(
  handler: (detail: ChecklistProgressDetail) => void
): () => void {
  const listener = (event: Event) => {
    const detail = (event as CustomEvent<ChecklistProgressDetail>).detail;
    if (detail && typeof detail.lessonId === "string") handler(detail);
  };
  window.addEventListener(CHECKLIST_PROGRESS_EVENT, listener);
  return () => window.removeEventListener(CHECKLIST_PROGRESS_EVENT, listener);
}
