import { describe, expect, it } from "vitest";
import {
  buildResourceStoragePath,
  isResourceStoragePathFor,
  validateResourceUploadMeta,
} from "../lib/resource-upload";

const courseId = "11111111-2222-4333-8444-555555555555";
const lessonId = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const valid = { course_id: courseId, lesson_id: lessonId, file_name: "Lecture 1.mp4", mime_type: "video/mp4", size: 40 * 1024 * 1024 };

describe("validateResourceUploadMeta", () => {
  it("accepts a 40 MB video (the case the proxied route could not carry)", () => {
    const result = validateResourceUploadMeta(valid);
    expect("meta" in result && result.meta.size).toBe(40 * 1024 * 1024);
  });

  it("rejects oversize, empty, bad MIME and non-uuid ids", () => {
    expect(validateResourceUploadMeta({ ...valid, size: 50 * 1024 * 1024 + 1 })).toEqual({ error: "file-invalid" });
    expect(validateResourceUploadMeta({ ...valid, size: 0 })).toEqual({ error: "file-invalid" });
    expect(validateResourceUploadMeta({ ...valid, mime_type: "application/x-msdownload" })).toEqual({ error: "file-type-invalid" });
    expect(validateResourceUploadMeta({ ...valid, course_id: "not-a-uuid" })).toEqual({ error: "invalid" });
    expect(validateResourceUploadMeta(null)).toEqual({ error: "invalid" });
  });
});

describe("storage path scheme", () => {
  it("builds course/<course>/<lesson>-<uuid>-<safe-name> and finalize accepts only its own", () => {
    const result = validateResourceUploadMeta(valid);
    if (!("meta" in result)) throw new Error("expected valid meta");
    const path = buildResourceStoragePath(result.meta);
    expect(path.startsWith(`course/${courseId}/${lessonId}-`)).toBe(true);
    expect(path.endsWith("-lecture-1.mp4")).toBe(true);
    expect(isResourceStoragePathFor(path, courseId, lessonId)).toBe(true);
    // Another lesson/course, traversal, or a media/ path can never finalize.
    expect(isResourceStoragePathFor(path, courseId, courseId)).toBe(false);
    expect(isResourceStoragePathFor(`course/${courseId}/../secret`, courseId, lessonId)).toBe(false);
    expect(isResourceStoragePathFor("media/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee-file.pdf", courseId, lessonId)).toBe(false);
    expect(isResourceStoragePathFor(undefined, courseId, lessonId)).toBe(false);
  });
});
