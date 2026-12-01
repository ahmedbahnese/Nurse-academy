import { describe, expect, it } from "vitest";
import { parsePreviewRole, previewEffectiveRoles, previewRoleLabel, previewTargetPath } from "../lib/role-preview";

describe("parsePreviewRole", () => {
  it("accepts exactly the four preview roles and nothing else", () => {
    expect(parsePreviewRole("student")).toBe("student");
    expect(parsePreviewRole("academy-manager")).toBe("academy-manager");
    expect(parsePreviewRole("academy-instructor")).toBe("academy-instructor");
    expect(parsePreviewRole("independent-instructor")).toBe("independent-instructor");
    expect(parsePreviewRole("admin")).toBeNull();
    expect(parsePreviewRole("teacher")).toBeNull();
    expect(parsePreviewRole("")).toBeNull();
    expect(parsePreviewRole(null)).toBeNull();
    expect(parsePreviewRole(undefined)).toBeNull();
  });
});

describe("previewTargetPath", () => {
  it("opens each role's real dashboard", () => {
    expect(previewTargetPath("student")).toBe("/dashboard");
    expect(previewTargetPath("academy-manager")).toBe("/dashboard/academy-manager");
    expect(previewTargetPath("academy-instructor")).toBe("/dashboard/instructor");
    expect(previewTargetPath("independent-instructor")).toBe("/dashboard/instructor");
  });
});

describe("previewEffectiveRoles", () => {
  it("narrows to exactly one role — never wider than the account", () => {
    expect(previewEffectiveRoles("student")).toEqual(["student"]);
    expect(previewEffectiveRoles("academy-instructor")).toEqual(["teacher"]);
    expect(previewEffectiveRoles("independent-instructor")).toEqual(["teacher"]);
    expect(previewEffectiveRoles("academy-manager")).toEqual(["admin"]);
  });
});

describe("previewRoleLabel", () => {
  it("labels every role in both languages", () => {
    expect(previewRoleLabel("student", "ar")).toBe("طالب");
    expect(previewRoleLabel("student", "en")).toBe("Student");
    expect(previewRoleLabel("academy-manager", "ar")).toBe("مدير أكاديمية");
    expect(previewRoleLabel("independent-instructor", "en")).toBe("Independent instructor");
  });
});
