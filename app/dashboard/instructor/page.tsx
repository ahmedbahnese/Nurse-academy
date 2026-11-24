import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createSeoMetadata } from "@/lib/seo";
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
  const publishedCount = courses.filter((course) => course.status === "published").length;
  const draftCount = courses.filter((course) => course.status === "draft").length;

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

        <section className="instructor-stats" aria-label={isEnglish ? "Course summary" : "ملخص الدورات"}>
          <article><span>{isEnglish ? "Assigned courses" : "الدورات المسندة"}</span><strong>{courses.length}</strong></article>
          <article><span>{isEnglish ? "Published" : "منشورة"}</span><strong>{publishedCount}</strong></article>
          <article><span>{isEnglish ? "Drafts" : "مسودات"}</span><strong>{draftCount}</strong></article>
        </section>

        <section className="instructor-section">
          <div className="instructor-section-heading">
            <div>
              <span className="instructor-kicker">{isEnglish ? "YOUR COURSES" : "دوراتك"}</span>
              <h2>{isEnglish ? "Assigned courses" : "الدورات المسندة إليك"}</h2>
            </div>
            <span className="instructor-count">{courses.length}</span>
          </div>

          {hasError ? (
            <div className="instructor-empty"><h3>{isEnglish ? "Courses could not be loaded" : "تعذر تحميل الدورات"}</h3><p>{isEnglish ? "Please try again later. Your access scope has not been changed." : "يرجى المحاولة لاحقًا. لم يتغير نطاق صلاحياتك."}</p></div>
          ) : courses.length === 0 ? (
            <div className="instructor-empty"><h3>{isEnglish ? "No assigned courses yet" : "لا توجد دورات مسندة بعد"}</h3><p>{isEnglish ? "Courses assigned to your instructor account will appear here." : "ستظهر هنا الدورات التي يسندها مدير الأكاديمية إلى حسابك."}</p></div>
          ) : (
            <div className="instructor-course-grid">
              {courses.map((course) => (
                <article className="instructor-course-card" key={course.id}>
                  <div className="instructor-course-card-top"><span className={`instructor-status instructor-status-${course.status}`}>{course.status === "published" ? (isEnglish ? "Published" : "منشورة") : course.status === "draft" ? (isEnglish ? "Draft" : "مسودة") : (isEnglish ? "Archived" : "مؤرشفة")}</span><span aria-hidden="true">✦</span></div>
                  <h3>{isEnglish ? course.title_en : course.title_ar}</h3>
                  <p>{isEnglish ? (course.category_en || course.category_ar || "Nursing education") : (course.category_ar || course.category_en || "تعليم التمريض")}</p>
                  <div className="instructor-course-card-footer"><Link href={`/dashboard/instructor/courses/${course.id}`}>{isEnglish ? "Open builder →" : "فتح المنشئ ←"}</Link>{course.status === "published" && <Link href={`/courses/${course.slug}`}>{isEnglish ? "View course →" : "عرض الدورة ←"}</Link>}</div>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="instructor-planned">
          <div><span className="instructor-kicker">{isEnglish ? "NEXT, WITH APPROVED SERVER WORKFLOWS" : "لاحقًا بعد اعتماد العمليات الخادمية"}</span><h2>{isEnglish ? "More instructor tools are intentionally pending" : "أدوات المدرس الإضافية مؤجلة عمدًا"}</h2><p>{isEnglish ? "Course authoring, student analytics, exams, messages, and exports remain disabled until their server actions and RLS policies are approved." : "يبقى إنشاء المحتوى وتحليلات الطلاب والامتحانات والرسائل والتصدير معطلًا إلى حين اعتماد العمليات الخادمية وسياسات RLS الخاصة بها."}</p></div>
          <span className="instructor-lock" aria-hidden="true">◇</span>
        </section>
      </div>
    </main>
  );
}
