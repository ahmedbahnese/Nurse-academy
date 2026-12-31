// Pure helpers for the lesson video player (Batch 21, audit H3).
// Kept out of components/lesson-video.tsx so they are unit-testable
// (vitest cannot import .tsx in this repo: tsconfig jsx=preserve).

export type ConnectionLike = { saveData?: boolean; effectiveType?: string } | undefined | null;

/**
 * preload for a direct-file lesson video, honoring data-saver / slow
 * links. Batch 26: 3g joins 2g — on a 3g-class link the metadata +
 * first-frame download (through the /api/resources authorization
 * chain for stored videos) competes with the lesson payload itself
 * and reads as a hang; the native play button loads on tap instead,
 * and the resume seek still applies as metadata arrives.
 */
export function preferredVideoPreload(
  connection: ConnectionLike,
  primary = false
): "auto" | "metadata" | "none" {
  if (!connection) return "metadata";
  if (connection.saveData) return "none";
  if (
    connection.effectiveType === "slow-2g" ||
    connection.effectiveType === "2g" ||
    connection.effectiveType === "3g"
  ) {
    return "none";
  }
  // Batch 35: the primary (first) lesson video preloads "auto" on a
  // fast (4g-class) link so the authorization redirect + first B2
  // ranges happen while the student reads, not after the tap — cold
  // starts measured 8.69s vs 0.58s cached. Unknown connection (iOS
  // Safari has no navigator.connection) stays "metadata": never
  // guess a fast link and burn data. Secondary videos never auto.
  if (primary && connection.effectiveType === "4g") return "auto";
  return "metadata";
}

/** Embed URL with autoplay, for after the student taps the facade. */
export function embedAutoplayUrl(src: string): string {
  try {
    const url = new URL(src);
    url.searchParams.set("autoplay", "1");
    return url.href;
  } catch {
    return src;
  }
}
