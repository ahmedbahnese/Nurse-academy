import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { ManagedCourse } from "@/lib/supabase/types";
import { signOutAction } from "@/app/auth/actions";
import { createSeoMetadata } from "@/lib/seo";

export const metadata: Metadata = createSeoMetadata({
  title: "لوحة حساب المتعلم والمدرس",
  description: "صفحة حساب خاصة تعرض معلومات المستخدم والدورات المسندة وفق الدور الممنوح داخل Nurse Academy.",
  path: "/dashboard",
  index: false,
  follow: false
});
export const dynamic = "force-dynamic";

type Enrollment = { id: string; course_id: string; status: string; enrolled_at: string };

export default async function DashboardPage() {
  const user = await requireUser();
  const supabase = await createClient();
  let assignedCourses: Pick<ManagedCourse, "id" | "title_ar" | "title_en" | "slug" | "status">[] = [];
  let enrolledCourses: { id: string; title_ar: string; title_en: string; slug: string; status: string; enrolled_at: string }[] = [];
  let enrollmentLoadFailed = false;

  if (user.roles.includes("teacher")) {
    const { data: assignments, error } = await supabase.from("course_teachers").select("course_id").eq("teacher_id", user.id);
    if (error) enrollmentLoadFailed = true;
    const ids = (assignments ?? []).map((row) => row.course_id);
    if (ids.length) {
      const { data, error: courseError } = await supabase.from("courses").select("id,title_ar,title_en,slug,status").in("id", ids).order("updated_at", { ascending: false });
      if (courseError) enrollmentLoadFailed = true;
      assignedCourses = (data ?? []) as typeof assignedCourses;
    }
  }

  if (user.roles.includes("student")) {
    const { data: enrollments, error } = await supabase
      .from("course_enrollments")
      .select("id,course_id,status,enrolled_at")
      .eq("student_id", user.id)
      .order("enrolled_at", { ascending: false });
    if (error) enrollmentLoadFailed = true;
    const records = (enrollments ?? []) as Enrollment[];
    const courseIds = [...new Set(records.map((item) => item.course_id))];
    if (courseIds.length) {
      const { data: courseData, error: courseError } = await supabase
        .from("courses")
        .select("id,title_ar,title_en,slug,status")
        .in("id", courseIds);
      if (courseError) enrollmentLoadFailed = true;
      const coursesById = new Map((courseData ?? []).map((course) => [course.id, course]));
      enrolledCourses = records.flatMap((record) => {
        const course = coursesById.get(record.course_id);
        return course ? [{ ...course, status: record.status, enrolled_at: record.enrolled_at }] : [];
      });
    }
  }

  const en = user.preferredLanguage === "en";
  const roleLabels = { admin: en ? "Administrator" : "مدير", teacher: en ? "Instructor" : "مدرس", student: en ? "Student" : "طالب" };
  const roles = user.roles.map((role) => roleLabels[role]).join(en ? ", " : "، ");
  const name = user.displayName || user.email.split("@")[0];
  const statusLabel = (value: string) => en
    ? ({ active: "In progress", completed: "Completed", withdrawn: "Withdrawn", published: "Published", draft: "Draft", archived: "Archived" }[value] ?? value)
    : ({ active: "قيد التعلم", completed: "مكتملة", withdrawn: "منسحب", published: "منشورة", draft: "مسودة", archived: "مؤرشفة" }[value] ?? value);

  return (
    <div className="learning-dashboard" dir={en ? "ltr" : "rtl"}>
      <aside className="learning-sidebar" aria-label={en ? "Account navigation" : "التنقل في الحساب"}>
        <Link href="/" className="learning-brand"><span className="learning-brand-mark" aria-hidden="true">N</span><span><strong>Nurse Academy</strong><small>LEARN · CARE · EXCEL</small></span></Link>
        <p className="learning-nav-label">{en ? "LEARNING SPACE" : "مساحة التعلم"}</p>
        <nav className="learning-nav">
          <Link href="/dashboard" aria-current="page"><span aria-hidden="true">▦</span>{en ? "Overview" : "نظرة عامة"}</Link>
          <Link href="/catalog"><span aria-hidden="true">▤</span>{en ? "Course catalog" : "كتالوج الدورات"}</Link>
          {user.roles.includes("admin") && <Link href="/admin"><span aria-hidden="true">⚙</span>{en ? "Administration" : "الإدارة"}</Link>}
        </nav>
        <div className="learning-sidebar-bottom"><span className="learning-avatar" aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span><span className="learning-user-mini"><strong>{name}</strong><small>{roles}</small></span><form action={signOutAction}><button type="submit" className="icon-button" aria-label={en ? "Sign out" : "تسجيل الخروج"} title={en ? "Sign out" : "تسجيل الخروج"}>↗</button></form></div>
      </aside>

      <div className="learning-main">
        <header className="learning-topbar"><div><span className="learning-overline">{en ? "YOUR LEARNING SPACE" : "مساحة التعلم الخاصة بك"}</span><span className="learning-email" dir="ltr">{user.email}</span></div><Link className="button button-secondary button-small" href="/catalog">{en ? "Explore courses" : "استكشف الدورات"}</Link></header>
        <section className="learning-welcome"><div><span className="learning-overline">{en ? "NURSE ACADEMY · LEARN. CARE. EXCEL." : "نيرس أكاديمي · تعلّم. اعتنِ. تميّز."}</span><h1>{en ? `Welcome back, ${name}` : `مرحبًا بعودتك، ${name}`}</h1><p>{en ? "Your account and learning records, in one place." : "حسابك وسجلات تعلمك في مساحة واحدة."}</p></div><div className="learning-welcome-icon" aria-hidden="true">✚</div></section>

        <section className="learning-content-grid">
          <div className="learning-course-column">
            <div className="learning-section-heading"><div><span className="learning-overline">{en ? "LEARNING" : "التعلم"}</span><h2>{user.roles.includes("teacher") ? (en ? "Courses assigned to you" : "الدورات المسندة إليك") : (en ? "My courses" : "دوراتي")}</h2></div><span className="learning-count">{user.roles.includes("teacher") ? assignedCourses.length : enrolledCourses.length}</span></div>
            {enrollmentLoadFailed ? <div className="learning-state learning-error" role="alert">{en ? "We could not load your learning records right now. Please try again later." : "تعذر تحميل سجلات التعلم الآن. يرجى المحاولة لاحقًا."}</div> : user.roles.includes("teacher") ? (
              assignedCourses.length ? <div className="learning-course-list">{assignedCourses.map((course) => <article className="learning-course-card" key={course.id}><span className="learning-course-icon" aria-hidden="true">✚</span><div className="learning-course-copy"><span className="learning-course-meta">{en ? "Assigned course" : "دورة مسندة"}</span><h3>{en ? course.title_en : course.title_ar}</h3><p>{en ? course.title_ar : course.title_en}</p></div><span className={`status-pill status-${course.status}`}>{statusLabel(course.status)}</span></article>)}</div> : <div className="learning-state"><span className="learning-state-icon" aria-hidden="true">▤</span><h3>{en ? "No assigned courses yet" : "لا توجد دورات مسندة بعد"}</h3><p>{en ? "Courses assigned to your instructor account will appear here." : "ستظهر هنا الدورات التي يسندها المدير إلى حسابك كمدرس."}</p></div>
            ) : enrolledCourses.length ? <div className="learning-course-list">{enrolledCourses.map((course) => <article className="learning-course-card" key={course.id}><span className="learning-course-icon" aria-hidden="true">✚</span><div className="learning-course-copy"><span className="learning-course-meta">{en ? "Enrolled course" : "دورة مسجل فيها"}</span><h3>{en ? course.title_en : course.title_ar}</h3><p>{en ? course.title_ar : course.title_en}</p></div><span className="status-pill">{statusLabel(course.status)}</span></article>)}</div> : <div className="learning-state"><span className="learning-state-icon" aria-hidden="true">▤</span><h3>{en ? "Your learning journey starts here" : "رحلتك التعليمية تبدأ من هنا"}</h3><p>{en ? "Courses you enroll in will appear here. Browse the catalog to find your next topic." : "ستظهر هنا الدورات التي تسجل فيها. تصفح الكتالوج لاكتشاف موضوعك التالي."}<br /><Link className="text-link" href="/catalog">{en ? "Browse course catalog →" : "تصفح كتالوج الدورات ←"}</Link></p></div>}
          </div>

          <aside className="learning-profile-column"><section className="learning-profile-card"><span className="learning-avatar learning-avatar-large" aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span><span className="learning-overline">{en ? "ACCOUNT PROFILE" : "ملف الحساب"}</span><h2>{name}</h2><p dir="ltr">{user.email}</p><div className="learning-profile-divider" /><dl><div><dt>{en ? "Account role" : "الدور"}</dt><dd>{roles}</dd></div><div><dt>{en ? "Language" : "اللغة"}</dt><dd>{en ? "English" : "العربية"}</dd></div></dl></section><section className="learning-help-card"><span className="learning-help-icon" aria-hidden="true">?</span><h3>{en ? "Need a hand?" : "هل تحتاج إلى مساعدة؟"}</h3><p>{en ? "Browse available courses or contact your platform administrator for account support." : "تصفح الدورات المتاحة أو تواصل مع مدير المنصة للمساعدة في حسابك."}</p><Link href="/catalog" className="text-link">{en ? "Explore learning →" : "استكشف التعلم ←"}</Link></section></aside>
        </section>
      </div>
    </div>
  );
}
