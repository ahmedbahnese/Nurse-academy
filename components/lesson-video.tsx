"use client";

// Lesson video player — Batch 16 (Ahmed 2026-12-19).
//
// - Resume: the watch position is saved on this device (localStorage,
//   keyed by the resource/lesson id) every couple of seconds while
//   playing, on pause, and when the page hides. Reopening the lesson
//   seeks back to where the student stopped and shows a small chip
//   with a "start over" button. Finishing the video clears the save.
// - Data saving (Batch 21, audit H3): preload="metadata" instead of
//   "auto", so opening the lesson no longer downloads the whole mp4 —
//   only enough to show duration/first frame and apply the resume seek.
//   On data-saver or 2g connections preload drops to "none" (nothing
//   downloads until play; the resume seek then applies as metadata
//   loads). Once the student presses play, preload switches to "auto"
//   so the browser progressively buffers ahead of the playhead (range
//   requests against the signed storage URL) — the anti-stutter
//   behavior is kept during playback, where it matters.
// - Embeds (YouTube/Vimeo): LessonVideoEmbed below is a click-to-load
//   facade — no third-party iframe (and its trackers/bytes) until the
//   student taps play. The lesson page still renders a bare iframe;
//   swapping it for <LessonVideoEmbed> is a one-line change there.

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { embedAutoplayUrl, preferredVideoPreload, type ConnectionLike } from "@/lib/video-preload";
import { accumulateWatched, isVideoDone, markVideoDone, readVideoDone } from "@/lib/video-done";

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
  const [playing, setPlaying] = useState(false);
  // Batch 24: ✓ when the video is done (ended or >=90% actually
  // watched). Persisted on this device; navigator + status chips
  // update live via the na-video-done event.
  const [done, setDone] = useState(false);
  const storedDone = useSyncExternalStore(
    (onChange) => { window.addEventListener("na-video-done", onChange); return () => window.removeEventListener("na-video-done", onChange); },
    () => readVideoDone(storageKey),
    () => false
  );
  const watchedRef = useRef(0);
  const lastPositionRef = useRef<number | null>(null);
  const doneRef = useRef(false);
  // Data-saver / 2g: download nothing until play. Server snapshot is
  // "metadata" (matches SSR); the client snapshot applies right after
  // hydration, before any meaningful download.
  const connectionPreload = useSyncExternalStore(
    () => () => {},
    () => preferredVideoPreload((navigator as Navigator & { connection?: ConnectionLike }).connection),
    () => "metadata" as const
  );
  const preload = playing ? "auto" : connectionPreload;
  const key = `na-video-progress:${storageKey}`;

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (readVideoDone(storageKey)) doneRef.current = true;
    const completeVideo = () => {
      if (doneRef.current) return;
      doneRef.current = true;
      setDone(true);
      markVideoDone(storageKey);
    };

    // Progressive buffering ahead of the playhead once actually playing.
    const onPlay = () => {
      video.preload = "auto";
      setPlaying(true);
    };
    video.addEventListener("play", onPlay);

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
      const acc = accumulateWatched(watchedRef.current, lastPositionRef.current, video.currentTime);
      watchedRef.current = acc.watchedSeconds;
      lastPositionRef.current = acc.lastPosition;
      if (isVideoDone(watchedRef.current, video.duration, false)) completeVideo();
      const now = Date.now();
      if (now - lastSaveRef.current >= 2000) {
        lastSaveRef.current = now;
        save();
      }
    };
    const onEnded = () => {
      completeVideo();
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
      // Batch 24 hang fix: stop buffering immediately on navigate so
      // the next lesson/content is not competing with this video's
      // download on a weak connection.
      try { video.pause(); video.removeAttribute("src"); video.load(); } catch { /* ignore */ }
      video.removeEventListener("play", onPlay);
      video.removeEventListener("loadedmetadata", onLoadedMetadata);
      video.removeEventListener("timeupdate", onTimeUpdate);
      video.removeEventListener("pause", save);
      video.removeEventListener("ended", onEnded);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", save);
    };
  }, [key, storageKey]);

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
      <video ref={videoRef} src={src} controls playsInline preload={preload} />
      {(done || storedDone) && <span className="lesson-video-done" role="status">{ar ? "الفيديو" : "Video"} <b aria-hidden="true">✓</b></span>}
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

/**
 * Click-to-load facade for embedded lesson videos (YouTube/Vimeo).
 * Renders a play button only — the third-party iframe loads (with
 * autoplay) after the student taps, saving data and trackers on
 * lesson open. Same allow/fullscreen behavior as the bare iframe it
 * replaces.
 */
export function LessonVideoEmbed({ src, title, ar }: { src: string; title: string; ar: boolean }) {
  const [loaded, setLoaded] = useState(false);
  if (loaded) {
    return (
      <iframe
        src={embedAutoplayUrl(src)}
        title={title}
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
      />
    );
  }
  return (
    <button
      type="button"
      className="lesson-video-embed-facade"
      onClick={() => setLoaded(true)}
      aria-label={ar ? `تشغيل الفيديو: ${title}` : `Play video: ${title}`}
    >
      <span className="lesson-video-embed-play" aria-hidden="true">
        <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5Z" /></svg>
      </span>
      <span>{ar ? "تشغيل الفيديو" : "Play video"}</span>
    </button>
  );
}
