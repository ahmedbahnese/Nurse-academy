import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { resolveEffectiveRoles, PREVIEW_COOKIE } from "@/lib/role-preview";

export type AppRole = "student" | "teacher" | "admin";

// Batch 25: memoized per request, and guests (no Supabase auth cookie)
// return immediately instead of paying a getClaims round-trip on every
// public page. A present-but-invalid cookie still goes through the
// full verification below.
export const getCurrentUser = cache(async () => {
  const cookieStore = await cookies();
  const hasAuthCookie = cookieStore.getAll().some((cookie) => cookie.name.includes("-auth-token"));
  if (!hasAuthCookie) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (error || typeof userId !== "string") return null;

  const [{ data: profile }, { data: roleRows }] = await Promise.all([
    supabase.from("profiles").select("id,email,display_name,preferred_language").eq("id", userId).maybeSingle(),
    supabase.from("user_roles").select("role").eq("user_id", userId)
  ]);

  const rawRoles = (roleRows ?? []).map((row) => row.role as AppRole);
  const isAdmin = rawRoles.includes("admin");
  // Real "view as role" (Batch 11): only an admin can hold a preview
  // cookie, and it only NARROWS the effective roles — a preview can
  // never grant a power the account does not already have, and no
  // preview keeps "admin" (academy-manager narrows to no app role:
  // a real manager is membership-scoped, audit 2026-12-24 H7 — see
  // lib/role-preview.ts). Every guard below and every
  // `roles.includes(...)` check in pages/actions/APIs therefore
  // blocks admin powers during any preview. The raw `isAdmin` flag
  // stays truthful so the preview entry/exit flow can still
  // recognise the admin while their effective roles are narrowed;
  // it must never be used as an authorization check elsewhere.
  let previewCookieValue: string | undefined;
  if (isAdmin) {
    try {
      previewCookieValue = (await cookies()).get(PREVIEW_COOKIE)?.value;
    } catch {
      previewCookieValue = undefined;
    }
  }
  const { roles, previewRole } = resolveEffectiveRoles(rawRoles, previewCookieValue);

  return {
    id: userId,
    email: profile?.email ?? "",
    displayName: profile?.display_name ?? "",
    preferredLanguage: profile?.preferred_language === "en" ? "en" as const : "ar" as const,
    roles,
    isAdmin,
    previewRole,
    isPreviewing: previewRole !== null
  };
});

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/**
 * Lightweight student gate for hot paths (Batch 26): checklist ticks,
 * mark-complete and /api/resources only need "signed in + effective
 * student role + user id" — the profile row (email/name/language)
 * that getCurrentUser() also fetches is dead weight there, paid on
 * every tick and every video/image load. Same verification and the
 * same preview narrowing as getCurrentUser(); one query fewer.
 * Returns null for guests AND for signed-in non-students; callers
 * that must distinguish (server actions redirecting guests to
 * /login, as requireUser did) use requireStudentId() below.
 */
export const getStudentId = cache(async (): Promise<string | null> => {
  const cookieStore = await cookies();
  if (!cookieStore.getAll().some((cookie) => cookie.name.includes("-auth-token"))) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (error || typeof userId !== "string") return null;
  const { data: roleRows } = await supabase.from("user_roles").select("role").eq("user_id", userId);
  const rawRoles = (roleRows ?? []).map((row) => row.role as AppRole);
  let previewCookieValue: string | undefined;
  if (rawRoles.includes("admin")) {
    try {
      previewCookieValue = cookieStore.get(PREVIEW_COOKIE)?.value;
    } catch {
      previewCookieValue = undefined;
    }
  }
  const { roles } = resolveEffectiveRoles(rawRoles, previewCookieValue);
  return roles.includes("student") ? userId : null;
});

/**
 * Server-action variant: guests redirect to /login exactly as
 * requireUser() did; a signed-in non-student returns null so the
 * action can answer its own unauthorized result.
 */
export async function requireStudentId(): Promise<string | null> {
  const cookieStore = await cookies();
  if (!cookieStore.getAll().some((cookie) => cookie.name.includes("-auth-token"))) {
    redirect("/login");
  }
  return getStudentId();
}

export async function requireRole(role: AppRole) {
  const user = await requireUser();
  if (!user.roles.includes(role)) redirect("/dashboard?error=unauthorized");
  return user;
}

/**
 * Raw admin check — bypasses preview narrowing. Only the role-preview
 * entry flow uses this: while previewing as a student, the admin must
 * still be able to switch to another role, and every other guard must
 * keep using the narrowed effective roles.
 */
export async function requireAdminAccount() {
  const user = await requireUser();
  if (!user.isAdmin) redirect("/dashboard?error=unauthorized");
  return user;
}

export async function requireCourseManager() {
  const user = await requireUser();
  if (!user.roles.includes("admin") && !user.roles.includes("teacher")) redirect("/dashboard?error=unauthorized");
  return user;
}
