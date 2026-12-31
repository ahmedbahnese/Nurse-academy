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
  // Batch 33: assigned courses + courses this teacher created themselves
  // (created_by), merged and de-duplicated. The created_by read returns
  // nothing extra until the teacher-course sitting SQL is live if RLS
  // hides own drafts — assigned courses keep working either way.
  const [{ data: assignments, error: assignmentError }, { data: ownCourses, error: ownError }] = await Promise.all([
    supabase.from("course_teachers").select("course_id").eq("teacher_id", userId).limit(500),
    supabase
      .from("courses")
      .select("id,title_ar,title_en,slug,category_ar,category_en,status,updated_at")
      .eq("created_by", userId)
      .order("updated_at", { ascending: false })
      .limit(500),
  ]);

  const courseIds = [...new Set((assignments ?? []).map((assignment) => assignment.course_id))];
  let assignedCourses: AssignedCourse[] = [];
  let assignedLoadError = false;
  if (courseIds.length > 0) {
    const { data, error } = await supabase
      .from("courses")
      .select("id,title_ar,title_en,slug,category_ar,category_en,status,updated_at")
      .in("id", courseIds)
      .order("updated_at", { ascending: false })
      .limit(500);
    assignedCourses = (data ?? []) as AssignedCourse[];
    assignedLoadError = Boolean(error);
  }

  const byId = new Map<string, AssignedCourse>();
  for (const course of [...assignedCourses, ...((ownCourses ?? []) as AssignedCourse[])]) byId.set(course.id, course);
  const courses = [...byId.values()].sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  return { courses, hasError: Boolean(assignmentError) || assignedLoadError || Boolean(ownError) };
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
            <p>
              <Link href="/dashboard/instructor/new-course" className="button button-primary">
                {isEnglish ? "+ Create a new course (draft)" : "+ إنشاء دورة جديدة (مسودة)"}
              </Link>{" "}
              <Link href="/dashboard/instructor/ai-builder" className="button">
                {isEnglish ? "🤖 Teacher AI builder" : "🤖 مساعد المدرس بالذكاء الاصطناعي"}
              </Link>
            </p>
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
