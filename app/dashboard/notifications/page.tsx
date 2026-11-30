import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createSeoMetadata } from "@/lib/seo";
import { NotificationsCenter, type NotificationItem } from "@/components/notifications-center";

export const metadata: Metadata = createSeoMetadata({
  title: "الإشعارات",
  description: "إشعارات حسابك في Nurse Academy: التسجيل في الدورات والدروس الجديدة ونتائج الامتحانات والشهادات.",
  path: "/dashboard/notifications",
  index: false,
  follow: false
});
export const dynamic = "force-dynamic";

type Filter = "all" | "unread" | "read";

export default async function NotificationsPage({
  searchParams
}: {
  searchParams: Promise<{ filter?: string }>;
}) {
  const user = await requireUser();
  const ar = user.preferredLanguage !== "en";
  const params = await searchParams;
  const filter: Filter = params.filter === "unread" || params.filter === "read" ? params.filter : "all";

  const supabase = await createClient();
  let query = supabase
    .from("notifications")
    .select("id,title_ar,title_en,body_ar,body_en,read_at,created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(200);
  if (filter === "unread") query = query.is("read_at", null);
  if (filter === "read") query = query.not("read_at", "is", null);
  const { data, error } = await query;
  const notifications = (data ?? []) as NotificationItem[];

  const { count: unreadCount } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .is("read_at", null);

  return <div className="student-support-page" dir={ar ? "rtl" : "ltr"}>
    <Link href="/dashboard" className="student-support-back">{ar ? "← العودة إلى لوحة الحساب" : "← Back to account dashboard"}</Link>
    {error ? (
      <div className="student-support-page-card">
        <span className="student-overline">{ar ? "الإشعارات" : "NOTIFICATIONS"}</span>
        <h1>{ar ? "تعذّر تحميل الإشعارات" : "Notifications could not be loaded"}</h1>
        <p>{ar ? "حدث خطأ أثناء تحميل إشعاراتك. حاول مرة أخرى لاحقًا." : "Something went wrong while loading your notifications. Please try again later."}</p>
      </div>
    ) : (
      <NotificationsCenter
        notifications={notifications}
        filter={filter}
        unreadCount={unreadCount ?? 0}
        locale={user.preferredLanguage}
      />
    )}
  </div>;
}
