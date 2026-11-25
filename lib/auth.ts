import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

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

  return {
    id: userId,
    email: profile?.email ?? "",
    displayName: profile?.display_name ?? "",
    preferredLanguage: profile?.preferred_language === "en" ? "en" as const : "ar" as const,
    roles: (roleRows ?? []).map((row) => row.role as AppRole)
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

export async function requireCourseManager() {
  const user = await requireUser();
  if (!user.roles.includes("admin") && !user.roles.includes("teacher")) redirect("/dashboard?error=unauthorized");
  return user;
}
