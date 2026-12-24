import { describe, expect, it } from "vitest";
import { accumulateWatched, isVideoDone, lessonVideoDoneKey, videoDoneKey } from "../lib/video-done";

describe("isVideoDone", () => {
  it("ended always counts", () => {
    expect(isVideoDone(0, 600, true)).toBe(true);
  });
  it("90% watched counts, 89% does not", () => {
    expect(isVideoDone(540, 600, false)).toBe(true);
    expect(isVideoDone(534, 600, false)).toBe(false);
  });
  it("unknown duration never counts without ended", () => {
    expect(isVideoDone(9999, 0, false)).toBe(false);
    expect(isVideoDone(9999, Number.NaN, false)).toBe(false);
  });
});

describe("accumulateWatched", () => {
  it("counts normal playback deltas", () => {
    let s = accumulateWatched(0, null, 0);
    s = accumulateWatched(s.watchedSeconds, s.lastPosition, 1);
    s = accumulateWatched(s.watchedSeconds, s.lastPosition, 2);
    expect(s.watchedSeconds).toBe(2);
  });
  it("seeking to the end adds nothing", () => {
    const s = accumulateWatched(10, 10, 590);
    expect(s.watchedSeconds).toBe(10);
    expect(isVideoDone(s.watchedSeconds, 600, false)).toBe(false);
  });
  it("pause (no movement) and rewind add nothing", () => {
    expect(accumulateWatched(10, 10, 10).watchedSeconds).toBe(10);
    expect(accumulateWatched(10, 10, 5).watchedSeconds).toBe(10);
  });
});

describe("keys", () => {
  it("lesson key matches LessonVideo storageKey", () => {
    expect(lessonVideoDoneKey("abc")).toBe(videoDoneKey("lesson:abc"));
  });
});
