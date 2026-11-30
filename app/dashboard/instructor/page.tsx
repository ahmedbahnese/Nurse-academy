import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createSeoMetadata } from "@/lib/seo";
import { InstructorCourseGrid } from "@/components/instructor-course-grid";
import type { ManagedCourse } from "@/lib/supabase/types";

export const metadata: Metadata = createSeoMetadata({
  title: "لوحة المدرس",
  description: "مساحة عمل المدرس في Nurse Academy للدورات المسندة إليه.",
  path: "/dashboard/instructor",
  index: false,
  follow: false
});

export const dynamic = "force-dynamic";

type AssignedCourse = Pick<ManagedCourse, "id" | "title_ar" | "title_en" | "slug" | "category_ar" | "category_en" | "status" | "updated_at">;

async function loadAssignedCourses(userId: string) {
  const supabase = await createClient();
  const { data: assignments, error: assignmentError } = await supabase
    .from("course_teachers")
    .select("course_id")
    .eq("teacher_id", userId)
    .limit(500);

  const courseIds = [...new Set((assignments ?? []).map((assignment) => assignment.course_id))];
  if (assignmentError || courseIds.length === 0) {
    return { courses: [] as AssignedCourse[], hasError: Boolean(assignmentError) };
  }

  const { data, error } = await supabase
    .from("courses")
    .select("id,title_ar,title_en,slug,category_ar,category_en,status,updated_at")
    .in("id", courseIds)
    .order("updated_at", { ascending: false })
    .limit(500);

  return { courses: (data ?? []) as AssignedCourse[], hasError: Boolean(error) };
}

export default async function InstructorDashboardPage() {
  const user = await requireRole("teacher");
  const { courses, hasError } = await loadAssignedCourses(user.id);
  const isEnglish = user.preferredLanguage === "en";
  const name = user.displayName || user.email.split("@")[0];

  return (
    <main className="instructor-dashboard" dir={isEnglish ? "ltr" : "rtl"}>
      <div className="container instructor-shell">
        <header className="instructor-topbar">
          <Link href="/dashboard" className="instructor-back">← {isEnglish ? "Workspace" : "مساحة العمل"}</Link>
          <span className="instructor-account">{user.email}</span>
        </header>

        <section className="instructor-hero">
          <div>
            <span className="instructor-kicker">NURSE ACADEMY · INSTRUCTOR SPACE</span>
            <h1>{isEnglish ? `Welcome back, ${name}` : `مرحبًا بعودتك، ${name}`}</h1>
            <p>{isEnglish ? "A focused view of the courses assigned to your instructor account." : "نظرة مركزة على الدورات المسندة إلى حسابك كمدرس."}</p>
          </div>
          <div className="instructor-hero-mark" aria-hidden="true">✚</div>
        </section>

        <InstructorCourseGrid courses={courses} hasError={hasError} isEnglish={isEnglish} />

        <section className="instructor-planned">
          <div><span className="instructor-kicker">{isEnglish ? "AVAILABLE NOW · STILL BEING BUILT" : "متاح الآن · وما زال قيد الإنشاء"}</span><h2>{isEnglish ? "Authoring, exams, analytics and messages are available — exports are next" : "إنشاء المحتوى والامتحانات والتحليلات والرسائل متاحة الآن — والتصدير قادم"}</h2><p>{isEnglish ? "Open any assigned course to author lessons and manage its exams and assignments. Student analytics and messages are available from your dashboard. Exports are not built yet." : "افتح أي دورة مسندة إليك لإنشاء الدروس وإدارة امتحاناتها وواجباتها. تحليلات الطلاب والرسائل متاحة من لوحتك. أما التصدير فلم يُبنَ بعد."}</p></div>
          <span className="instructor-lock" aria-hidden="true">◇</span>
        </section>
      </div>
    </main>
  );
}
