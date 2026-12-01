/**
 * Real "view as role" (Batch 11) — pure mapping, no I/O, fully tested.
 *
 * The old role preview was a mock: hardcoded module names and an explicit
 * "no data loaded" empty state. Ahmed asked for the real thing: clicking
 * a role opens that role's ACTUAL dashboard with REAL data.
 *
 * How it works (see lib/auth.ts + app/admin/preview/[role]/page.tsx):
 * an admin-only page sets the `na_view_as` cookie and redirects to the
 * real dashboard. `getCurrentUser()` then narrows the admin's effective
 * roles to that one role, so every page, guard and action on the site
 * treats the admin as that role while previewing. Nothing is faked and
 * nobody is impersonated: the account stays the admin's own account,
 * RLS still sees the admin's own user id, and the preview can only
 * NARROW powers, never widen them.
 *
 * Effective roles per preview role:
 * - student -> ["student"]: the real student dashboard (/dashboard) with
 *   the admin account's own enrollments (the admin account also holds
 *   the student role, so this is real data).
 * - academy-instructor / independent-instructor -> ["teacher"]: the real
 *   instructor dashboard (/dashboard/instructor) with the account's real
 *   assigned courses (honest empty state when none are assigned).
 * - academy-manager -> ["admin"]: the real manager dashboard
 *   (/dashboard/academy-manager). The manager page scopes by
 *   `roles.includes("admin")` (all academies), so narrowing to teacher
 *   would show an empty page for an admin with no academy membership.
 *   The banner states this scope plainly: all academies, because the
 *   account is an administrator.
 */

export type PreviewRole = "student" | "academy-manager" | "academy-instructor" | "independent-instructor";

export const PREVIEW_ROLES: readonly PreviewRole[] = ["student", "academy-manager", "academy-instructor", "independent-instructor"];

export const PREVIEW_COOKIE = "na_view_as";

/** A preview lasts one working session (8 hours), then it ends by itself. */
export const PREVIEW_COOKIE_MAX_AGE_SECONDS = 8 * 60 * 60;

export function parsePreviewRole(value: string | null | undefined): PreviewRole | null {
  if (!value) return null;
  return (PREVIEW_ROLES as readonly string[]).includes(value) ? (value as PreviewRole) : null;
}

/** The real dashboard a preview role opens. */
export function previewTargetPath(role: PreviewRole): string {
  if (role === "student") return "/dashboard";
  if (role === "academy-manager") return "/dashboard/academy-manager";
  return "/dashboard/instructor";
}

export type EffectiveRole = "student" | "teacher" | "admin";

/** The roles the site enforces while this preview is active. */
export function previewEffectiveRoles(role: PreviewRole): EffectiveRole[] {
  if (role === "student") return ["student"];
  if (role === "academy-manager") return ["admin"];
  return ["teacher"];
}

export function previewRoleLabel(role: PreviewRole, locale: "ar" | "en"): string {
  const labels: Record<PreviewRole, { ar: string; en: string }> = {
    student: { ar: "طالب", en: "Student" },
    "academy-manager": { ar: "مدير أكاديمية", en: "Academy manager" },
    "academy-instructor": { ar: "مدرس أكاديمية", en: "Academy instructor" },
    "independent-instructor": { ar: "مدرس مستقل", en: "Independent instructor" },
  };
  return labels[role][locale];
}
