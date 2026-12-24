import type { Metadata } from "next";
import { AccountSettings, type AccountSummary } from "@/components/account-settings";
import { requireUser } from "@/lib/auth";
import { createPrivateMetadata } from "@/lib/seo";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = createPrivateMetadata({
  title: "إعدادات الحساب",
  description: "إدارة الاسم الظاهر واللغة والمظهر وأمان حساب Nurse Academy.",
  path: "/account/settings"
});
export const dynamic = "force-dynamic";

/**
 * Batch 26 — account page summary from the signed-in user's own real
 * records only: enrollments, valid certificates (with course titles),
 * taught courses, managed academies (owner/manager membership), and
 * unread notifications. Any failed read flips its `*Error` flag so the
 * UI shows "unavailable" instead of a fabricated zero/empty state.
 * academy_memberships is read defensively (select * + JS filter), the
 * same pattern as lib/academy-manager.ts for that live-built table.
 */
async function loadAccountSummary(userId: string, roles: string[]): Promise<AccountSummary> {
  const supabase = await createClient();
  const [
    { data: enrollmentRows, error: enrollmentError },
    { data: certificateRows, error: certificateError },
    { data: taughtRows, error: taughtError },
    { data: membershipRows, error: membershipError },
    { count: unreadNotifications, error: notificationError }
  ] = await Promise.all([
    supabase.from("course_enrollments").select("status").eq("student_id", userId).in("status", ["active", "completed"]).limit(500),
    supabase.from("certificates").select("id,certificate_number,course_id,issued_at").eq("student_id", userId).is("revoked_at", null).order("issued_at", { ascending: false }).limit(50),
    roles.includes("teacher") || roles.includes("admin")
      ? supabase.from("course_teachers").select("course_id").eq("teacher_id", userId).limit(500)
      : Promise.resolve({ data: [] as { course_id: string }[], error: null }),
    supabase.from("academy_memberships").select("*").eq("user_id", userId).limit(100),
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", userId).is("read_at", null)
  ]);

  const managedIds = [...new Set(
    ((membershipRows ?? []) as Record<string, unknown>[])
      .filter((row) => row.role === "owner" || row.role === "manager")
      .map((row) => (typeof row.academy_id === "string" ? row.academy_id : ""))
      .filter(Boolean)
  )];
  const certificateCourseIds = [...new Set((certificateRows ?? []).map((row) => row.course_id as string))];
  const [{ data: certificateCourses, error: certificateCourseError }, { data: academyRows, error: academyError }] =
    await Promise.all([
      certificateCourseIds.length
        ? supabase.from("courses").select("id,title_ar,title_en").in("id", certificateCourseIds).limit(100)
        : Promise.resolve({ data: [] as { id: string; title_ar: string; title_en: string }[], error: null }),
      managedIds.length
        ? supabase.from("academies").select("id,name_ar,name_en,slug").in("id", managedIds).limit(100)
        : Promise.resolve({ data: [] as { id: string; name_ar: string; name_en: string; slug: string }[], error: null })
    ]);

  const courseById = new Map((certificateCourses ?? []).map((row) => [row.id as string, row]));
  const enrollments = enrollmentRows ?? [];

  return {
    roles,
    activeEnrollments: enrollments.filter((row) => row.status === "active").length,
    completedEnrollments: enrollments.filter((row) => row.status === "completed").length,
    enrollmentsError: Boolean(enrollmentError),
    certificates: (certificateRows ?? []).map((row) => ({
      id: row.id as string,
      certificateNumber: row.certificate_number as string,
      courseTitleAr: courseById.get(row.course_id as string)?.title_ar ?? "",
      courseTitleEn: courseById.get(row.course_id as string)?.title_en ?? "",
      issuedAt: row.issued_at as string
    })),
    certificatesError: Boolean(certificateError || certificateCourseError),
    taughtCourses: new Set((taughtRows ?? []).map((row) => row.course_id as string)).size,
    taughtError: Boolean(taughtError),
    managedAcademies: (academyRows ?? []).map((row) => ({
      id: row.id as string,
      nameAr: row.name_ar as string,
      nameEn: row.name_en as string,
      slug: row.slug as string
    })),
    academiesError: Boolean(membershipError || academyError),
    unreadNotifications: unreadNotifications ?? 0,
    notificationsError: Boolean(notificationError)
  };
}

export default async function AccountSettingsPage() {
  const user = await requireUser();
  const summary = await loadAccountSummary(user.id, user.roles);
  return <AccountSettings
    userId={user.id}
    displayName={user.displayName}
    email={user.email}
    locale={user.preferredLanguage}
    summary={summary}
  />;
}
