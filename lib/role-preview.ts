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
 * - academy-manager -> [] (no app role): the real manager dashboard
 *   (/dashboard/academy-manager). "Academy manager" is NOT a
 *   `user_roles` role — a real manager's power comes from an
 *   'owner'/'manager' row in `academy_memberships`, and the manager
 *   page/actions scope by membership unless the effective roles
 *   include "admin" (all academies). The old mapping returned
 *   ["admin"], so previewing a manager passed EVERY admin guard and
 *   action on the site (audit 2026-12-24 H7) — the preview narrowed
 *   nothing. With no effective role the preview behaves like a real
 *   membership-scoped manager: the manager page shows only academies
 *   where this account holds a manager membership (honest empty
 *   state when it holds none), staff actions re-check membership,
 *   and every admin-only page/action/API blocks exactly as it would
 *   for a non-admin. That blocking is the correct behaviour.
 *   Entry/exit/switching still work because they use the raw
 *   `isAdmin` account flag (requireAdminAccount), never the
 *   narrowed roles. Note the inherent preview limit, unchanged for
 *   every preview role: RLS still sees the admin's own user id, so
 *   this restricts the app's server-side guards/actions, not direct
 *   database access with the admin's own token.
 */

export type PreviewRole = "student" | "academy-manager" | "academy-instructor" | "independent-instructor";

export const PREVIEW_ROLES: readonly PreviewRole[] = ["student", "academy-manager", "academy-instructor", "independent-instructor"];

export const PREVIEW_COOKIE = "na_view_as";

/**
 * Display-only mirror of the preview role (Batch 12 fix). The banner
 * used to be a server component that read the httpOnly cookie in the
 * root layout — but a dynamic read in the shared layout flipped the
 * WHOLE app dynamic (every route ƒ, catalog ISR lost). The banner is
 * now a client component that reads THIS cookie from document.cookie,
 * so the layout stays fully static. This cookie carries only the role
 * name (display text, not a secret); enforcement still reads the
 * httpOnly `na_view_as` cookie server-side, so tampering with the
 * label can only change the strip's wording, never any permission.
 * Same value, same 8-hour expiry, same path — set and deleted together
 * with the enforcement cookie.
 */
export const PREVIEW_LABEL_COOKIE = "na_view_as_label";

/** A preview lasts one working session (8 hours), then it ends by itself. */
export const PREVIEW_COOKIE_MAX_AGE_SECONDS = 8 * 60 * 60;

export function parsePreviewRole(value: string | null | undefined): PreviewRole | null {
  if (!value) return null;
  return (PREVIEW_ROLES as readonly string[]).includes(value) ? (value as PreviewRole) : null;
}

/**
 * Read the preview role out of a `document.cookie`-style header string
 * ("a=b; na_view_as_label=student; c=d"). Pure — used by the client
 * banner, tested in tests/role-preview.test.ts.
 */
export function readPreviewRoleFromCookieString(header: string | null | undefined): PreviewRole | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === PREVIEW_LABEL_COOKIE) return parsePreviewRole(decodeURIComponent(rest.join("=")));
  }
  return null;
}

/** The real dashboard a preview role opens. */
export function previewTargetPath(role: PreviewRole): string {
  if (role === "student") return "/dashboard";
  if (role === "academy-manager") return "/dashboard/academy-manager";
  return "/dashboard/instructor";
}

export type EffectiveRole = "student" | "teacher" | "admin";

/**
 * The roles the site enforces while this preview is active. No preview
 * ever yields "admin": academy-manager maps to NO app role because a
 * real manager's scope is their academy memberships, not a
 * `user_roles` row (see header). Returning "teacher" or "student"
 * instead would grant powers a pure manager does not have (course
 * management via requireCourseManager, enrollment/exams), so the
 * empty set is the faithful narrowing.
 */
export function previewEffectiveRoles(role: PreviewRole): EffectiveRole[] {
  if (role === "student") return ["student"];
  if (role === "academy-manager") return [];
  return ["teacher"];
}

/**
 * Resolve effective roles from the account's raw roles and the preview
 * cookie value. Pure — `getCurrentUser()` (lib/auth.ts) is the only
 * caller, and tests/role-preview.test.ts pins the rules:
 * - Only an account whose raw roles include "admin" can preview at
 *   all; a preview cookie on any other account is ignored entirely.
 * - No/invalid cookie: raw roles pass through unchanged (real admin
 *   and real student/teacher/manager accounts are unaffected).
 * - Valid cookie: roles narrow to previewEffectiveRoles(), which
 *   never includes "admin" — so requireRole("admin"),
 *   requireCourseManager() and every `roles.includes("admin")` check
 *   block during EVERY preview, academy-manager included.
 */
export function resolveEffectiveRoles(
  rawRoles: readonly EffectiveRole[],
  previewCookieValue: string | null | undefined
): { roles: EffectiveRole[]; previewRole: PreviewRole | null } {
  if (!rawRoles.includes("admin")) return { roles: [...rawRoles], previewRole: null };
  const previewRole = parsePreviewRole(previewCookieValue);
  if (!previewRole) return { roles: [...rawRoles], previewRole: null };
  return { roles: previewEffectiveRoles(previewRole), previewRole };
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
