"use client";

// Lesson video player — Batch 16 (Ahmed 2026-12-19).
//
// - Resume: the watch position is saved on this device (localStorage,
//   keyed by the resource/lesson id) every couple of seconds while
//   playing, on pause, and when the page hides. Reopening the lesson
//   seeks back to where the student stopped and shows a small chip
//   with a "start over" button. Finishing the video clears the save.
// - No stutter: preload="auto" makes the browser progressively buffer
//   ahead of the playhead (range requests against the signed storage
//   URL) instead of waiting for each chunk at the moment it is needed,
//   and the resume seek fetches from the saved position directly.

import { useEffect, useRef, useState } from "react";

type SavedProgress = { t: number; d: number; at: number };

function formatTime(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = h > 0 ? String(m).padStart(2, "0") : String(m);
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function LessonVideo({ src, storageKey, ar }: { src: string; storageKey: string; ar: boolean }) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const lastSaveRef = useRef(0);
  const [resumedAt, setResumedAt] = useState<number | null>(null);
  const key = `na-video-progress:${storageKey}`;

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const readSaved = (): SavedProgress | null => {
      try {
        const raw = window.localStorage.getItem(key);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as SavedProgress;
        return typeof parsed?.t === "number" && parsed.t > 0 ? parsed : null;
      } catch {
        return null;
      }
    };

    const save = () => {
      const t = video.currentTime;
      const d = video.duration;
      if (!Number.isFinite(t) || t < 3) return;
      try {
        if (Number.isFinite(d) && d > 0 && t >= d - 5) {
          window.localStorage.removeItem(key);
        } else {
          window.localStorage.setItem(key, JSON.stringify({ t, d: Number.isFinite(d) ? d : 0, at: Date.now() } satisfies SavedProgress));
        }
      } catch {
        // Storage full/blocked: resume simply will not persist.
      }
    };

    const onLoadedMetadata = () => {
      const saved = readSaved();
      if (!saved) return;
      const d = video.duration;
      if (saved.t > 5 && (!Number.isFinite(d) || saved.t < d - 8)) {
        video.currentTime = saved.t;
        setResumedAt(saved.t);
      }
    };
    const onTimeUpdate = () => {
      const now = Date.now();
      if (now - lastSaveRef.current >= 2000) {
        lastSaveRef.current = now;
        save();
      }
    };
    const onEnded = () => {
      try {
        window.localStorage.removeItem(key);
      } catch {
        // ignore
      }
      setResumedAt(null);
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") save();
    };

    video.addEventListener("loadedmetadata", onLoadedMetadata);
    video.addEventListener("timeupdate", onTimeUpdate);
    video.addEventListener("pause", save);
    video.addEventListener("ended", onEnded);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", save);
    return () => {
      save();
      video.removeEventListener("loadedmetadata", onLoadedMetadata);
      video.removeEventListener("timeupdate", onTimeUpdate);
      video.removeEventListener("pause", save);
      video.removeEventListener("ended", onEnded);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", save);
    };
  }, [key]);

  const startOver = () => {
    const video = videoRef.current;
    try {
      window.localStorage.removeItem(key);
    } catch {
      // ignore
    }
    if (video) video.currentTime = 0;
    setResumedAt(null);
  };

  return (
    <div className="lesson-video-wrap">
      <video ref={videoRef} src={src} controls playsInline preload="auto" />
      {resumedAt !== null && (
        <div className="lesson-video-resume" role="status">
          <span>{ar ? `استكمال من ${formatTime(resumedAt)}` : `Resumed from ${formatTime(resumedAt)}`}</span>
          <button type="button" onClick={startOver}>
            {ar ? "إعادة من البداية" : "Start over"}
          </button>
          <button type="button" aria-label={ar ? "إغلاق" : "Dismiss"} onClick={() => setResumedAt(null)}>
            ×
          </button>
        </div>
      )}
    </div>
  );
}
