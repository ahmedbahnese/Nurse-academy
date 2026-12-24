// Video-done detection — Batch 24 (Ahmed 2026-12-24).
//
// A lesson video counts as done (✓) when it ended OR the student
// actually watched >= 90% of it. "Watched" is accumulated played time
// (segments between timeupdate ticks while playing), NOT the furthest
// playhead position — seeking to the end does not fake completion.
// Persisted per device in localStorage (learning_progress has no
// video column; DB column proposed in stage/sitting-2026-12-24b.sql).

export const VIDEO_DONE_THRESHOLD = 0.9;
export const VIDEO_DONE_EVENT = "na-video-done";

export function videoDoneKey(storageKey: string): string {
  return `na-video-done:${storageKey}`;
}

export function lessonVideoDoneKey(lessonId: string): string {
  return videoDoneKey(`lesson:${lessonId}`);
}

/** Pure threshold check: ended, or watchedSeconds covers >=90% of duration. */
export function isVideoDone(watchedSeconds: number, duration: number, ended: boolean): boolean {
  if (ended) return true;
  if (!Number.isFinite(duration) || duration <= 0) return false;
  if (!Number.isFinite(watchedSeconds) || watchedSeconds <= 0) return false;
  return watchedSeconds / duration >= VIDEO_DONE_THRESHOLD;
}

/**
 * Accumulate watched time from playhead samples. Only forward deltas
 * of at most `maxDelta` seconds count (a seek jump adds nothing);
 * pauses add nothing because the playhead does not move.
 */
export function accumulateWatched(
  watchedSeconds: number,
  lastPosition: number | null,
  position: number,
  maxDelta = 2.5
): { watchedSeconds: number; lastPosition: number } {
  if (lastPosition === null || !Number.isFinite(position)) {
    return { watchedSeconds, lastPosition: position };
  }
  const delta = position - lastPosition;
  const counted = delta > 0 && delta <= maxDelta ? delta : 0;
  return { watchedSeconds: watchedSeconds + counted, lastPosition: position };
}

export function readVideoDone(storageKey: string): boolean {
  try {
    return window.localStorage.getItem(videoDoneKey(storageKey)) !== null;
  } catch {
    return false;
  }
}

export function markVideoDone(storageKey: string): void {
  try {
    window.localStorage.setItem(videoDoneKey(storageKey), JSON.stringify({ at: Date.now() }));
  } catch {
    // Storage blocked: the ✓ still shows for this session via the event.
  }
  try {
    window.dispatchEvent(new CustomEvent(VIDEO_DONE_EVENT, { detail: { storageKey } }));
  } catch {
    // ignore
  }
}
