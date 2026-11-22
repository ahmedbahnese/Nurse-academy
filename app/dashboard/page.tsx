import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { ManagedCourse } from "@/lib/supabase/types";
import { signOutAction } from "@/app/auth/actions";

export const metadata: Metadata = { title: "حسابي | Nurse Academy", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await requireUser();
  const supabase = await createClient();
  let assignedCourses: Pick<ManagedCourse, "id" | "title_ar" | "title_en" | "slug" | "status">[] = [];
  if (user.roles.includes("teacher")) {
    const { data: assignments } = await supabase.from("course_teachers").select("course_id").eq("teacher_id", user.id);
    const ids = (assignments ?? []).map((row) => row.course_id);
    if (ids.length) {
      const { data } = await supabase.from("courses").select("id,title_ar,title_en,slug,status").in("id", ids).order("updated_at", { ascending: false });
      assignedCourses = (data ?? []) as typeof assignedCourses;
    }
  }

  const en = user.preferredLanguage === "en";
  const roleLabels = { admin: en ? "Administrator" : "مدير", teacher: en ? "Teacher" : "مدرس", student: en ? "Student" : "طالب" };
  const roles = user.roles.map((role) => roleLabels[role]).join(en ? ", " : "، ");
  return (
    <section className="section">
      <div className="container">
        <div className="page-hero dashboard-hero"><p className="section-kicker">NURSE ACADEMY</p><h1 className="page-title">{en ? "My account" : "حسابي"}</h1><p className="page-description">{en ? `Hello ${user.displayName || user.email}. Your roles: ${roles || "Student"}.` : `مرحبًا ${user.displayName || user.email}. أدوارك: ${roles || "طالب"}.`}</p></div>
        <div className="dashboard-actions">
          {user.roles.includes("admin") && <Link className="button button-primary" href="/admin">{en ? "Admin panel" : "لوحة الإدارة"}</Link>}
          <form action={signOutAction}><button className="button button-secondary" type="submit">{en ? "Sign out" : "تسجيل الخروج"}</button></form>
        </div>
        {user.roles.includes("teacher") ? (
          <section className="dashboard-panel"><h2>{en ? "Courses assigned to you" : "الدورات المسندة إليك"}</h2>{assignedCourses.length ? <ul className="assigned-course-list">{assignedCourses.map((course) => <li key={course.id}><span>{en ? course.title_en : course.title_ar} <small dir={en ? "ltr" : "rtl"}>{en ? course.title_ar : course.title_en}</small></span><span className={`status-pill status-${course.status}`}>{course.status}</span></li>)}</ul> : <p className="section-copy">{en ? "No courses have been assigned yet. Please contact the administrator." : "لم يُسند إليك أي مقرر حتى الآن. تواصل مع مدير المنصة."}</p>}</section>
        ) : <section className="dashboard-panel"><h2>{en ? "Student space" : "مساحة الطالب"}</h2><p className="section-copy">{en ? "Your account is secure. Enrolled courses will appear here when available." : "تم تأمين حسابك. ستظهر هنا الدورات المسجلة عند إضافتها إلى حسابك."}</p></section>}
      </div>
    </section>
  );
}
