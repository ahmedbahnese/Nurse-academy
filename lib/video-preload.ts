// Pure helpers for the lesson video player (Batch 21, audit H3).
// Kept out of components/lesson-video.tsx so they are unit-testable
// (vitest cannot import .tsx in this repo: tsconfig jsx=preserve).

export type ConnectionLike = { saveData?: boolean; effectiveType?: string } | undefined | null;

/** preload for a direct-file lesson video, honoring data-saver / 2g. */
export function preferredVideoPreload(connection: ConnectionLike): "metadata" | "none" {
  if (!connection) return "metadata";
  if (connection.saveData) return "none";
  if (connection.effectiveType === "slow-2g" || connection.effectiveType === "2g") return "none";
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
