import { describe, expect, it } from "vitest";
import { embedAutoplayUrl, preferredVideoPreload } from "../lib/video-preload";

describe("preferredVideoPreload (audit H3)", () => {
  it("defaults to metadata; auto only for primary on 4g (Batch 35)", () => {
    expect(preferredVideoPreload(undefined)).toBe("metadata");
    expect(preferredVideoPreload(null)).toBe("metadata");
    expect(preferredVideoPreload({})).toBe("metadata");
    expect(preferredVideoPreload({ effectiveType: "4g" })).toBe("metadata");
    expect(preferredVideoPreload({ effectiveType: "4g" }, true)).toBe("auto");
    // Unknown link (iOS Safari) never guesses fast, even primary.
    expect(preferredVideoPreload(undefined, true)).toBe("metadata");
    expect(preferredVideoPreload({}, true)).toBe("metadata");
  });

  it("downloads nothing until play on data-saver, 2g or 3g (Batch 26)", () => {
    expect(preferredVideoPreload({ effectiveType: "3g" })).toBe("none");
    expect(preferredVideoPreload({ saveData: true })).toBe("none");
    expect(preferredVideoPreload({ saveData: true, effectiveType: "4g" })).toBe("none");
    expect(preferredVideoPreload({ effectiveType: "2g" })).toBe("none");
    expect(preferredVideoPreload({ effectiveType: "slow-2g" })).toBe("none");
    expect(preferredVideoPreload({ effectiveType: "3g" }, true)).toBe("none");
    expect(preferredVideoPreload({ saveData: true, effectiveType: "4g" }, true)).toBe("none");
  });
});

describe("embedAutoplayUrl (click-to-load facade)", () => {
  it("adds autoplay=1 to YouTube/Vimeo embed URLs", () => {
    expect(embedAutoplayUrl("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ")).toBe(
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1"
    );
    expect(embedAutoplayUrl("https://player.vimeo.com/video/123456789")).toBe(
      "https://player.vimeo.com/video/123456789?autoplay=1"
    );
  });

  it("keeps existing params and survives invalid URLs", () => {
    expect(embedAutoplayUrl("https://player.vimeo.com/video/1?h=abc")).toContain("h=abc");
    expect(embedAutoplayUrl("not a url")).toBe("not a url");
  });
});
