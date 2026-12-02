import { describe, expect, it } from "vitest";
import { validateAvatarFile, AVATAR_MAX_BYTES } from "../lib/avatar-upload";

describe("validateAvatarFile", () => {
  it("accepts PNG/JPEG/WebP within 250 KB", () => {
    expect(validateAvatarFile({ type: "image/png", size: 100 * 1024 })).toBeNull();
    expect(validateAvatarFile({ type: "image/jpeg", size: AVATAR_MAX_BYTES })).toBeNull();
    expect(validateAvatarFile({ type: "image/webp", size: 1 })).toBeNull();
  });

  it("rejects other types", () => {
    expect(validateAvatarFile({ type: "image/gif", size: 1000 })).toBe("unsupported-type");
    expect(validateAvatarFile({ type: "image/svg+xml", size: 1000 })).toBe("unsupported-type");
    expect(validateAvatarFile({ type: "", size: 1000 })).toBe("unsupported-type");
  });

  it("rejects oversize files even of an allowed type", () => {
    expect(validateAvatarFile({ type: "image/png", size: AVATAR_MAX_BYTES + 1 })).toBe("too-large");
  });
});
