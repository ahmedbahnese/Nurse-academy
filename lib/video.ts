// Video links for lessons.
//
// A lesson video ALWAYS plays on-site (embedded player). The creator may
// additionally allow opening the source page from the site
// (video_allow_external) — but there is never a bare outbound link as the
// only way to watch. YouTube and Vimeo embed via their privacy player
// URLs; direct mp4/webm files play in a native <video> element.

export type VideoKind = "youtube" | "vimeo" | "direct" | "invalid";

export type ParsedVideo = {
  kind: VideoKind;
  /** On-site embed/player source. Null when the URL cannot be played here. */
  embedUrl: string | null;
  /** The source page the creator may allow opening (null when not applicable). */
  watchUrl: string | null;
  videoId: string | null;
};

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

function youtubeIdFromUrl(url: URL): string | null {
  const host = url.hostname.toLowerCase();
  if (host === "youtu.be") {
    const id = url.pathname.split("/").filter(Boolean)[0] ?? "";
    return YOUTUBE_ID.test(id) ? id : null;
  }
  if (host.endsWith("youtube.com") || host.endsWith("youtube-nocookie.com")) {
    const fromParam = url.searchParams.get("v") ?? "";
    if (YOUTUBE_ID.test(fromParam)) return fromParam;
    const parts = url.pathname.split("/").filter(Boolean);
    if ((parts[0] === "embed" || parts[0] === "shorts" || parts[0] === "live") && YOUTUBE_ID.test(parts[1] ?? "")) return parts[1];
  }
  return null;
}

function vimeoIdFromUrl(url: URL): string | null {
  const host = url.hostname.toLowerCase();
  if (!host.endsWith("vimeo.com")) return null;
  const parts = url.pathname.split("/").filter(Boolean);
  const id = parts[0] === "video" ? parts[1] : parts[0];
  return id && /^\d+$/.test(id) ? id : null;
}

export function parseVideoUrl(raw: string): ParsedVideo {
  const invalid: ParsedVideo = { kind: "invalid", embedUrl: null, watchUrl: null, videoId: null };
  const value = raw.trim();
  if (!value) return invalid;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return invalid;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return invalid;

  const youtubeId = youtubeIdFromUrl(url);
  if (youtubeId) {
    return {
      kind: "youtube",
      embedUrl: `https://www.youtube-nocookie.com/embed/${youtubeId}`,
      watchUrl: `https://www.youtube.com/watch?v=${youtubeId}`,
      videoId: youtubeId,
    };
  }
  const vimeoId = vimeoIdFromUrl(url);
  if (vimeoId) {
    return {
      kind: "vimeo",
      embedUrl: `https://player.vimeo.com/video/${vimeoId}`,
      watchUrl: `https://vimeo.com/${vimeoId}`,
      videoId: vimeoId,
    };
  }
  // Direct video file: the path (ignoring the query string) must end in a
  // playable extension. Only https is embedded on-site.
  if (url.protocol === "https:" && /\.(mp4|webm)$/i.test(url.pathname)) {
    return { kind: "direct", embedUrl: url.href, watchUrl: url.href, videoId: null };
  }
  return invalid;
}

/** True when the URL can be played on-site. Empty string means "no video". */
export function isPlayableVideoUrl(raw: string): boolean {
  return raw.trim() !== "" && parseVideoUrl(raw).kind !== "invalid";
}
