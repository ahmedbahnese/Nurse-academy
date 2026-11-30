"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import {
  MANAGER_MEMBERSHIP_ROLES,
  STAFF_MEMBERSHIP_ROLE,
  isAcademyManager,
  type SupabaseServerClient
} from "@/lib/academy-manager";
import { isStaffPermission, type StaffPermission } from "@/lib/academy-staff";

/**
 * Academy staff server actions.
 *
 * ENFORCEMENT IS REAL, not UI-only: every action re-checks
 * `isAcademyManager` server-side (platform admin, or an
 * 'owner'/'manager' membership row — the same rule as
 * `private.is_academy_manager`) BEFORE touching any table. A non-manager
 * gets `{ ok: false, code: "denied" }` and nothing is written; the RLS
 * `academy_staff_permissions_manage` policy (same SQL function) is a
 * second, independent gate on the write itself.
 *
 * Results are `{ ok, code }` state objects (same pattern as
 * `app/dashboard/actions.ts`); the client maps `code` to Arabic/English
 * copy. Nothing here redirects, so a denial is a clean in-place message.
 */

export type StaffActionResult = { ok: boolean; code: string };

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function validUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function validEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

type ManagerContext = { user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>; supabase: SupabaseServerClient } | null;

/** Signed-in user + manager proof for one academy, or null (clean denial). */
async function managerContext(academyId: string): Promise<ManagerContext> {
  if (!validUuid(academyId)) return null;
  const user = await getCurrentUser();
  if (!user) return null;
  const supabase = await createClient();
  const allowed = await isAcademyManager(supabase, user.id, user.roles.includes("admin"), academyId);
  if (!allowed) return null;
  return { user, supabase };
}

function revalidateManagerDashboard() {
  revalidatePath("/dashboard/academy-manager");
}

/**
 * Assign staff permissions to one user in one academy.
 * Form fields: `academy_id`, `user_ref` (email or user UUID),
 * `permission` (repeatable, values from the academy_staff_permission enum).
 *
 * Writes `academy_staff_permissions` (one row per permission, upsert on the
 * PK) and, best-effort, one `academy_memberships` row with role 'member'
 * (TO-CONFIRM: 'member' is not a confirmed enum value — see
 * lib/academy-manager.ts. If that insert fails the permissions still land
 * and the result carries code `done-membership-warning` instead of failing
 * the whole assignment; the membership row is enrichment, not the grant).
 * Live-confirmed 2026-11-30: `academy_memberships` has ONLY the 4 columns
 * (academy_id, user_id, role, created_at), so the insert supplies every
 * required column — the warning path now guards only the unconfirmed
 * 'member' enum value, not missing columns.
 * An existing 'owner'/'manager' membership is never downgraded: a duplicate
 * insert (23505) is treated as "already a member".
 */
export async function assignStaffAction(formData: FormData): Promise<StaffActionResult> {
  const academyId = text(formData, "academy_id");
  const userRef = text(formData, "user_ref");
  const permissions = [...new Set(
    formData.getAll("permission").filter((item): item is string => typeof item === "string" && isStaffPermission(item))
  )] as StaffPermission[];
  if (!validUuid(academyId) || !userRef || permissions.length === 0 || permissions.length > 4) {
    return { ok: false, code: "invalid" };
  }

  const ctx = await managerContext(academyId);
  if (!ctx) return { ok: false, code: "denied" };
  const { user, supabase } = ctx;

  // Resolve the target user. Email lookup works for admins; for a
  // non-admin manager it depends on the live `profiles` read policy
  // (Git RLS is self-or-admin). A UUID is accepted as-is and the
  // `academy_staff_permissions.user_id` FK enforces that the user exists.
  let targetId = "";
  if (validEmail(userRef)) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("id")
      .eq("email", userRef.toLowerCase())
      .maybeSingle();
    if (profile?.id) targetId = String(profile.id);
    else return { ok: false, code: "not-found" };
  } else if (validUuid(userRef)) {
    targetId = userRef;
  } else {
    return { ok: false, code: "not-found" };
  }

  // Best-effort membership row: never downgrade an owner/manager, never
  // fail the permission grant over it.
  let membershipWarning = false;
  const { error: membershipError } = await supabase
    .from("academy_memberships")
    .insert({ academy_id: academyId, user_id: targetId, role: STAFF_MEMBERSHIP_ROLE });
  if (membershipError && membershipError.code !== "23505") membershipWarning = true;

  const { error: permissionError } = await supabase.from("academy_staff_permissions").upsert(
    permissions.map((permission) => ({
      academy_id: academyId,
      user_id: targetId,
      permission,
      assigned_by: user.id
    })),
    { onConflict: "academy_id,user_id,permission" }
  );
  if (permissionError) return { ok: false, code: "error" };

  revalidateManagerDashboard();
  return { ok: true, code: membershipWarning ? "done-membership-warning" : "done" };
}

/**
 * Remove a single permission from one staff member. The membership row is
 * untouched — removing a permission never demotes an owner/manager.
 */
export async function removeStaffPermissionAction(formData: FormData): Promise<StaffActionResult> {
  const academyId = text(formData, "academy_id");
  const userId = text(formData, "user_id");
  const permission = text(formData, "permission");
  if (!validUuid(academyId) || !validUuid(userId) || !isStaffPermission(permission)) {
    return { ok: false, code: "invalid" };
  }
  const ctx = await managerContext(academyId);
  if (!ctx) return { ok: false, code: "denied" };

  const { error } = await ctx.supabase
    .from("academy_staff_permissions")
    .delete()
    .eq("academy_id", academyId)
    .eq("user_id", userId)
    .eq("permission", permission);
  if (error) return { ok: false, code: "error" };

  revalidateManagerDashboard();
  return { ok: true, code: "permission-removed" };
}

/**
 * Remove a staff member from an academy: deletes all their permission rows
 * and deletes their membership row ONLY when it is not an 'owner'/'manager'
 * row. Owners and managers keep their membership (and therefore their
 * management rights) — this action can never silently demote them.
 */
export async function removeStaffMemberAction(formData: FormData): Promise<StaffActionResult> {
  const academyId = text(formData, "academy_id");
  const userId = text(formData, "user_id");
  if (!validUuid(academyId) || !validUuid(userId)) {
    return { ok: false, code: "invalid" };
  }
  const ctx = await managerContext(academyId);
  if (!ctx) return { ok: false, code: "denied" };
  const { supabase } = ctx;

  const { error: permissionError } = await supabase
    .from("academy_staff_permissions")
    .delete()
    .eq("academy_id", academyId)
    .eq("user_id", userId);
  if (permissionError) return { ok: false, code: "error" };

  const { data: membership } = await supabase
    .from("academy_memberships")
    .select("role")
    .eq("academy_id", academyId)
    .eq("user_id", userId)
    .maybeSingle();
  const role = typeof (membership as { role?: unknown } | null)?.role === "string"
    ? ((membership as { role: string }).role)
    : "";
  if (role && !(MANAGER_MEMBERSHIP_ROLES as readonly string[]).includes(role)) {
    const { error: membershipError } = await supabase
      .from("academy_memberships")
      .delete()
      .eq("academy_id", academyId)
      .eq("user_id", userId);
    if (membershipError) return { ok: false, code: "error" };
  }

  revalidateManagerDashboard();
  return { ok: true, code: "removed" };
}
