import { describe, expect, it } from "vitest";
import { parsePreviewRole, previewEffectiveRoles, previewRoleLabel, previewTargetPath, readPreviewRoleFromCookieString, resolveEffectiveRoles, PREVIEW_ROLES } from "../lib/role-preview";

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
  });

  it("academy-manager narrows to NO app role (membership-scoped, audit H7)", () => {
    // A real academy manager holds no user_roles row for managing —
    // scope comes from academy_memberships. The old ["admin"] mapping
    // passed every admin guard/action while previewing a manager.
    expect(previewEffectiveRoles("academy-manager")).toEqual([]);
  });

  it("no preview ever yields admin", () => {
    for (const role of PREVIEW_ROLES) {
      expect(previewEffectiveRoles(role)).not.toContain("admin");
    }
  });
});

describe("resolveEffectiveRoles", () => {
  it("real accounts without a preview cookie keep their raw roles", () => {
    expect(resolveEffectiveRoles(["admin"], null)).toEqual({ roles: ["admin"], previewRole: null });
    expect(resolveEffectiveRoles(["admin", "student", "teacher"], undefined)).toEqual({
      roles: ["admin", "student", "teacher"],
      previewRole: null
    });
    expect(resolveEffectiveRoles(["student"], null)).toEqual({ roles: ["student"], previewRole: null });
    expect(resolveEffectiveRoles([], null)).toEqual({ roles: [], previewRole: null });
  });

  it("manager preview strips admin (and every other app role) from an admin account", () => {
    expect(resolveEffectiveRoles(["admin"], "academy-manager")).toEqual({
      roles: [],
      previewRole: "academy-manager"
    });
    expect(resolveEffectiveRoles(["admin", "student", "teacher"], "academy-manager").roles).toEqual([]);
  });

  it("student/instructor previews narrow an admin account to that role only", () => {
    expect(resolveEffectiveRoles(["admin", "student", "teacher"], "student").roles).toEqual(["student"]);
    expect(resolveEffectiveRoles(["admin", "student", "teacher"], "academy-instructor").roles).toEqual(["teacher"]);
    expect(resolveEffectiveRoles(["admin"], "independent-instructor").roles).toEqual(["teacher"]);
  });

  it("a preview cookie on a non-admin account is ignored entirely", () => {
    expect(resolveEffectiveRoles(["student"], "academy-manager")).toEqual({ roles: ["student"], previewRole: null });
    expect(resolveEffectiveRoles(["teacher"], "student")).toEqual({ roles: ["teacher"], previewRole: null });
    expect(resolveEffectiveRoles([], "student")).toEqual({ roles: [], previewRole: null });
  });

  it("an invalid cookie value leaves a real admin untouched", () => {
    expect(resolveEffectiveRoles(["admin"], "admin")).toEqual({ roles: ["admin"], previewRole: null });
    expect(resolveEffectiveRoles(["admin"], "")).toEqual({ roles: ["admin"], previewRole: null });
    expect(resolveEffectiveRoles(["admin"], "garbage")).toEqual({ roles: ["admin"], previewRole: null });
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
