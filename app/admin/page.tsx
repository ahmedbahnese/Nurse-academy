import type { Metadata } from "next";
import { AdminPanel } from "@/components/admin-panel";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { AdminUser, AppRole, ManagedCourse } from "@/lib/supabase/types";
import { createSeoMetadata } from "@/lib/seo";
import { sortCoursesByPhase } from "@/lib/course-order";

export const metadata: Metadata = createSeoMetadata({
  title: "إدارة منصة التعليم التمريضي",
  description: "لوحة خاصة لإدارة الدورات والمستخدمين في Nurse Academy؛ الوصول مخصص للمسؤولين الموثقين.",
  path: "/admin",
  index: false,
  follow: false
});
export const dynamic = "force-dynamic";

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const currentUser = await requireRole("admin");
  const supabase = await createClient();
  const [{ data: profiles, error: profilesError }, { data: roles, error: rolesError }, { data: courses, error: coursesError }, { data: assignments, error: assignmentsError }] = await Promise.all([
    supabase.from("profiles").select("id,email,display_name,preferred_language,created_at").order("created_at", { ascending: false }),
    supabase.from("user_roles").select("user_id,role"),
    supabase.from("courses").select("*").order("updated_at", { ascending: false }),
    supabase.from("course_teachers").select("course_id,teacher_id")
  ]);
  const roleMap = new Map<string, AppRole[]>();
  for (const item of roles ?? []) roleMap.set(item.user_id, [...(roleMap.get(item.user_id) ?? []), item.role as AppRole]);
  const users = (profiles ?? []).map((profile) => ({ ...profile, roles: roleMap.get(profile.id) ?? [] })) as AdminUser[];
  const params = await searchParams;
  const loadError = Boolean(profilesError || rolesError || coursesError || assignmentsError);

  return <AdminPanel users={users} courses={sortCoursesByPhase((courses ?? []) as ManagedCourse[])} assignments={assignments ?? []} status={params.status} loadError={loadError} currentAdmin={{ id: currentUser.id, email: currentUser.email, displayName: currentUser.displayName, preferredLanguage: currentUser.preferredLanguage }} />;
}
