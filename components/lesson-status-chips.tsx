"use client";

// Lesson status chips — Batch 24 (Ahmed 2026-12-24): «علامة صح مش تم».
// The student sees exactly where he reached: الفيديو ✓ / الشيك ليست ✓
// 27/27 / الامتحان ✓ (or 🔒 while the checklist is unfinished) — a
// prominent green ✓, not the word «تم», and not only a percent.
// Video state is device-persisted and updates live via event;
// checklist/exam states come from server data (router.refresh after
// ticks keeps them current).

import { useEffect, useState } from "react";
import { VIDEO_DONE_EVENT, lessonVideoDoneKey } from "@/lib/video-done";
import { onChecklistProgress } from "@/lib/checklist-progress";

export function LessonStatusChips({
  lessonId,
  hasVideo,
  checklistDone,
  checklistTotal,
  examState,
  ar
}: {
  lessonId: string;
  hasVideo: boolean;
  checklistDone: number;
  checklistTotal: number;
  /** "none" no exam, "locked" checklist unfinished, "open", "passed" */
  examState: "none" | "locked" | "open" | "passed";
  ar: boolean;
}) {
  const [videoDone, setVideoDone] = useState(false);
  // Batch 26: checklist count updates locally on tick (broadcast from
  // LessonChecklist) instead of waiting for a full page refresh. The
  // override clears whenever the server prop itself changes (boundary
  // refresh / navigation), so server truth always wins eventually.
  // The override is tagged with the server value it was based on:
  // once the prop itself moves (boundary refresh), the tag no longer
  // matches and the server value shows — no effect needed.
  const [checklistOverride, setChecklistOverride] = useState<{ base: number; lessonId: string; value: number } | null>(null);
  useEffect(() => onChecklistProgress((detail) => {
    if (detail.lessonId === lessonId) {
      setChecklistOverride({ base: checklistDone, lessonId, value: detail.done });
    }
  }), [lessonId, checklistDone]);
  useEffect(() => {
    const read = () => {
      try {
        setVideoDone(window.localStorage.getItem(lessonVideoDoneKey(lessonId)) !== null);
      } catch {
        setVideoDone(false);
      }
    };
    read();
    window.addEventListener(VIDEO_DONE_EVENT, read);
    window.addEventListener("storage", read);
    return () => {
      window.removeEventListener(VIDEO_DONE_EVENT, read);
      window.removeEventListener("storage", read);
    };
  }, [lessonId]);

  const shownChecklistDone =
    checklistOverride && checklistOverride.lessonId === lessonId && checklistOverride.base === checklistDone
      ? checklistOverride.value
      : checklistDone;
  const checklistComplete = checklistTotal > 0 && shownChecklistDone >= checklistTotal;
  // A just-completed checklist unlocks the exam chip immediately; the
  // server section below flips on the boundary refresh.
  const shownExamState = examState === "locked" && checklistComplete ? "open" : examState;
  return (
    <div className="lesson-status-chips" role="status" aria-label={ar ? "حالة الدرس" : "Lesson status"}>
      {hasVideo && (
        <span className={`lesson-status-chip${videoDone ? " is-done" : ""}`}>
          {ar ? "الفيديو" : "Video"}
          {videoDone && <b className="lesson-status-check" aria-label="✓">✓</b>}
        </span>
      )}
      {checklistTotal > 0 && (
        <span className={`lesson-status-chip${checklistComplete ? " is-done" : ""}`}>
          {ar ? "الشيك ليست" : "Checklist"} {shownChecklistDone}/{checklistTotal}
          {checklistComplete && <b className="lesson-status-check" aria-label="✓">✓</b>}
        </span>
      )}
      {shownExamState !== "none" && (
        <span className={`lesson-status-chip${shownExamState === "passed" ? " is-done" : ""}`}>
          {ar ? "الامتحان" : "Exam"}
          {shownExamState === "passed" && <b className="lesson-status-check" aria-label="✓">✓</b>}
          {shownExamState === "locked" && <span aria-label="🔒">🔒</span>}
        </span>
      )}
    </div>
  );
}
