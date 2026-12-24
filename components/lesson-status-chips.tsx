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

  const checklistComplete = checklistTotal > 0 && checklistDone >= checklistTotal;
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
          {ar ? "الشيك ليست" : "Checklist"} {checklistDone}/{checklistTotal}
          {checklistComplete && <b className="lesson-status-check" aria-label="✓">✓</b>}
        </span>
      )}
      {examState !== "none" && (
        <span className={`lesson-status-chip${examState === "passed" ? " is-done" : ""}`}>
          {ar ? "الامتحان" : "Exam"}
          {examState === "passed" && <b className="lesson-status-check" aria-label="✓">✓</b>}
          {examState === "locked" && <span aria-label="🔒">🔒</span>}
        </span>
      )}
    </div>
  );
}
