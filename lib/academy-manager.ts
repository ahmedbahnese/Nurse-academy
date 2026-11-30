import { createClient } from "@/lib/supabase/server";
import type { StaffPermission } from "@/lib/academy-staff";

/**
 * Server-only helpers for the academy manager dashboard.
 *
 * SCHEMA STATUS (2026-11-30) — the `academy_memberships` and
 * `course_academies` tables were built in live Supabase outside Git, so NO
 * `CREATE TABLE` for them exists in the repo and their exact column lists
 * are unconfirmed. Those two tables are read with `select("*")` and
 * defensive field access (same approach as batch 1's
 * `app/academies/[slug]/page.tsx`) and only rely on columns confirmed by
 * code grep or by a Git migration.
 *
 * The `academies` columns are CONFIRMED (live check 2026-11-30 ~01:20 EET,
 * Supabase SQL Editor, read-only): id, slug, name_ar, name_en,
 * description_ar, description_en (default ''), status (academy_status,
 * default 'draft'), created_by (nullable), created_at, updated_at. No
 * logo/cover columns. This file selects exactly those columns and uses no
 * other academy fields; there is no remaining TO-CONFIRM about them.
 * - `course_academies(course_id, academy_id)` — read by batch 1's academy
 *   page and by `private.can_manage_course`.
 * - `academy_staff_permissions(academy_id, user_id, permission,
 *   assigned_by, created_at)` — full CREATE TABLE in 20261124101500.
 * - `courses`, `course_enrollments`, `exams`, `assignments`,
 *   `assignment_submissions`, `profiles` — columns confirmed from Git
 *   migrations / existing pages (see the page that consumes them).
 *
 * TO-CONFIRM (live check needed before this can be called verified):
 * 1. `academy_member_role` enum values beyond 'owner'/'manager'. This file
 *    attempts new memberships with role 'member' (see STAFF_MEMBERSHIP_ROLE);
 *    if the live enum has no 'member' value the membership insert fails and
 *    the assign action still succeeds on the permission rows, reporting a
 *    warning (code `done-membership-warning`) instead of failing.
 * 2. Whether `academy_memberships` has extra NOT NULL columns without
 *    defaults (legacy docs mention a status + invited/accepted/removed
 *    timestamps) — same warning path covers it.
 * 3. Live RLS policies on `academy_memberships` (none exist in Git): the
 *    dashboard discovers managed academies by reading the caller's own
 *    membership rows, and staff names come from `profiles` (Git RLS there is
 *    self-or-admin only). If live policies block either read, a real manager
 *    sees an honest empty state / id-only staff rows instead of wrong data.
 *    The matching live fix is a self-read policy on `academy_memberships`
 *    plus manager-read on `profiles` limited to academy members — NOT
 *    applied here (stage only, no live changes).
 * 4. `private.is_academy_manager` lives in the `private` schema, which
 *    PostgREST does not expose by default, so it cannot be called from the
 *    JS client unless the project exposes that schema. `isAcademyManager`
 *    therefore checks the membership row directly (which is exactly what
 *    the SQL function checks, plus the admin branch) and only tries the
 *    private RPC as a best-effort fallback.
 */

export const MANAGER_MEMBERSHIP_ROLES = ["owner", "manager"] as const;

/** Role attempted for a newly added staff member's membership row. TO-CONFIRM: see header note 1. */
export const STAFF_MEMBERSHIP_ROLE = "member";

export type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

type Row = Record<string, unknown>;

export function rowText(row: Row, ...keys: string[]): string {
  for (const key of keys) {
    const value = row[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

function rowId(row: Row): string {
  return typeof row.id === "string" ? row.id : "";
}

export type ManagedAcademy = {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string;
  descriptionAr: string;
  descriptionEn: string;
  status: string;
  /** The caller's membership role ('owner' | 'manager'), or 'admin' for a platform admin with no membership row. */
  role: string;
};

export type AcademyCourseSummary = {
  id: string;
  titleAr: string;
  titleEn: string;
  slug: string;
  categoryAr: string;
  categoryEn: string;
  levelAr: string;
  levelEn: string;
  status: string;
  activeEnrollments: number;
  completedEnrollments: number;
  draftExams: number;
  ungradedSubmissions: number;
};

export type AcademyPending = {
  draftCourses: number;
  draftExams: number;
  ungradedSubmissions: number;
};

export type AcademyStaffMember = {
  userId: string;
  /** Null when the profile row could not be read (profiles RLS is self-or-admin in Git) — the UI then shows a short id, never an invented name. */
  displayName: string | null;
  email: string | null;
  /** Membership role when a membership row exists ('owner' | 'manager' | 'member' | …), else null. */
  membershipRole: string | null;
  permissions: StaffPermission[];
};

export type ManagedAcademyData = {
  academy: ManagedAcademy;
  courses: AcademyCourseSummary[];
  pending: AcademyPending;
  staff: AcademyStaffMember[];
  /** Distinct students with an active/completed enrollment in any of the academy's courses. */
  totalStudents: number;
};

/**
 * Server-side manager check. Mirrors `private.is_academy_manager` exactly:
 * platform admin OR a membership row with role 'owner'/'manager'. The
 * private RPC is tried as a fallback only; every failure path denies
 * (fail closed). Never rely on UI hiding alone — every staff server action
 * calls this first.
 */
export async function isAcademyManager(
  supabase: SupabaseServerClient,
  userId: string,
  isAdmin: boolean,
  academyId: string
): Promise<boolean> {
  if (isAdmin) return true;
  const { data } = await supabase
    .from("academy_memberships")
    .select("role")
    .eq("academy_id", academyId)
    .eq("user_id", userId)
    .limit(10);
  if ((data ?? []).some((row) => (MANAGER_MEMBERSHIP_ROLES as readonly string[]).includes(String((row as Row).role ?? "")))) {
    return true;
  }
  // Best-effort fallback: only works if the project exposes the `private`
  // schema to PostgREST (it does not by default). Any error means "no".
  try {
    const { data: rpcData } = await supabase
      .schema("private")
      .rpc("is_academy_manager", { target_academy_id: academyId });
    if (rpcData === true) return true;
  } catch {
    // Ignore — the direct membership check above is authoritative.
  }
  return false;
}

/**
 * Academy ids the user manages. Admins manage every academy (same as the
 * SQL function); everyone else manages the academies where they hold an
 * 'owner'/'manager' membership row. Returns `error: true` when the read
 * itself failed, so the page can show an honest error instead of "none".
 */
export async function getManagedAcademyIds(
  supabase: SupabaseServerClient,
  userId: string,
  isAdmin: boolean
): Promise<{ ids: string[]; roleByAcademy: Map<string, string>; error: boolean }> {
  if (isAdmin) {
    const { data, error } = await supabase.from("academies").select("id").limit(1000);
    const ids = [...new Set((data ?? []).map((row) => rowId(row as Row)).filter(Boolean))];
    return { ids, roleByAcademy: new Map(ids.map((id) => [id, "admin"])), error: Boolean(error) };
  }
  const { data, error } = await supabase
    .from("academy_memberships")
    .select("*")
    .eq("user_id", userId)
    .limit(1000);
  const roleByAcademy = new Map<string, string>();
  for (const raw of (data ?? []) as Row[]) {
    const academyId = typeof raw.academy_id === "string" ? raw.academy_id : "";
    const role = typeof raw.role === "string" ? raw.role : "";
    if (!academyId) continue;
    if ((MANAGER_MEMBERSHIP_ROLES as readonly string[]).includes(role)) {
      roleByAcademy.set(academyId, role);
    }
  }
  return { ids: [...roleByAcademy.keys()], roleByAcademy, error: Boolean(error) };
}

/** Academy row mapping — uses exactly the confirmed live columns (see header). */
export function toManagedAcademy(row: Row, role: string): ManagedAcademy | null {
  const id = rowId(row);
  if (!id) return null;
  const slug = rowText(row, "slug");
  const nameAr = rowText(row, "name_ar");
  const nameEn = rowText(row, "name_en");
  return {
    id,
    slug,
    nameAr,
    nameEn,
    descriptionAr: rowText(row, "description_ar"),
    descriptionEn: rowText(row, "description_en"),
    status: rowText(row, "status"),
    role
  };
}
