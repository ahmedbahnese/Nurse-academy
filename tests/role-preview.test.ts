import { describe, expect, it } from "vitest";
import { parsePreviewRole, previewEffectiveRoles, previewRoleLabel, previewTargetPath, readPreviewRoleFromCookieString } from "../lib/role-preview";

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

describe("readPreviewRoleFromCookieString", () => {
  it("finds the label cookie among other cookies and ignores bad values", () => {
    expect(readPreviewRoleFromCookieString("session=abc; na_view_as_label=student; theme=dark")).toBe("student");
    expect(readPreviewRoleFromCookieString("na_view_as_label=academy-manager")).toBe("academy-manager");
    expect(readPreviewRoleFromCookieString("na_view_as_label=admin")).toBeNull();
    expect(readPreviewRoleFromCookieString("na_view_as=student")).toBeNull();
    expect(readPreviewRoleFromCookieString("")).toBeNull();
    expect(readPreviewRoleFromCookieString(null)).toBeNull();
  });
});
