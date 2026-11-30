import { describe, expect, it } from "vitest";
import { parseVideoUrl, isPlayableVideoUrl } from "../lib/video";

describe("parseVideoUrl", () => {
  it("parses YouTube watch URLs to the privacy embed", () => {
    const out = parseVideoUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
    expect(out.kind).toBe("youtube");
    expect(out.videoId).toBe("dQw4w9WgXcQ");
    expect(out.embedUrl).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
    expect(out.watchUrl).toBe("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
  });

  it("parses youtu.be short links, shorts and embed URLs", () => {
    expect(parseVideoUrl("https://youtu.be/dQw4w9WgXcQ").kind).toBe("youtube");
    expect(parseVideoUrl("https://www.youtube.com/shorts/dQw4w9WgXcQ").videoId).toBe("dQw4w9WgXcQ");
    expect(parseVideoUrl("https://www.youtube.com/embed/dQw4w9WgXcQ").embedUrl).toContain("youtube-nocookie.com/embed/");
  });

  it("parses Vimeo URLs to the player embed", () => {
    const out = parseVideoUrl("https://vimeo.com/123456789");
    expect(out.kind).toBe("vimeo");
    expect(out.embedUrl).toBe("https://player.vimeo.com/video/123456789");
    expect(out.watchUrl).toBe("https://vimeo.com/123456789");
  });

  it("accepts direct https mp4/webm files as on-site video", () => {
    const out = parseVideoUrl("https://cdn.example.com/lesson1.mp4?token=abc");
    expect(out.kind).toBe("direct");
    expect(out.embedUrl).toBe("https://cdn.example.com/lesson1.mp4?token=abc");
  });

  it("rejects non-video pages, javascript: and garbage", () => {
    expect(parseVideoUrl("https://example.com/article").kind).toBe("invalid");
    expect(parseVideoUrl("https://example.com/video.avi").kind).toBe("invalid");
    expect(parseVideoUrl("javascript:alert(1)").kind).toBe("invalid");
    expect(parseVideoUrl("not a url").kind).toBe("invalid");
    expect(parseVideoUrl("").kind).toBe("invalid");
  });

  it("rejects http direct files (only https is embedded on-site)", () => {
    expect(parseVideoUrl("http://cdn.example.com/lesson1.mp4").kind).toBe("invalid");
  });

  it("isPlayableVideoUrl treats empty as 'no video' and invalid as false", () => {
    expect(isPlayableVideoUrl("")).toBe(false);
    expect(isPlayableVideoUrl("https://youtu.be/dQw4w9WgXcQ")).toBe(true);
    expect(isPlayableVideoUrl("https://example.com/nope")).toBe(false);
  });
});
