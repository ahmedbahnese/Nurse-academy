import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { parsePreviewRole, previewEffectiveRoles, PREVIEW_COOKIE, type PreviewRole } from "@/lib/role-preview";

export type AppRole = "student" | "teacher" | "admin";

export async function getCurrentUser() {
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
  // never grant a power the account does not already have. The raw
  // `isAdmin` flag stays truthful so the preview entry/exit flow can
  // still recognise the admin while their effective roles are narrowed.
  let previewRole: PreviewRole | null = null;
  if (isAdmin) {
    try {
      previewRole = parsePreviewRole((await cookies()).get(PREVIEW_COOKIE)?.value);
    } catch {
      previewRole = null;
    }
  }
  const roles = previewRole ? previewEffectiveRoles(previewRole) : rawRoles;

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
}

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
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
