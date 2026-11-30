import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { ManagedCourse } from "@/lib/supabase/types";
import { StudentDashboard } from "@/components/student-dashboard";
import { InstructorDashboard, type InstructorDashboardCourse } from "@/components/instructor-dashboard";
import { loadTeacherAnalytics } from "@/lib/instructor-analytics";
import { createSeoMetadata } from "@/lib/seo";

export const metadata: Metadata = createSeoMetadata({
  title: "لوحة الحساب",
  description: "مساحة حساب خاصة تعرض أدوات وبيانات المستخدم المصرح بها فقط.",
  path: "/dashboard",
  index: false,
  follow: false
});
export const dynamic = "force-dynamic";

type Enrollment = { id: string; course_id: string; status: "active" | "completed" | "withdrawn"; enrolled_at: string; completed_at: string | null };
type Course = Pick<ManagedCourse, "id" | "title_ar" | "title_en" | "description_ar" | "description_en" | "slug" | "status">;
type Section = { id: string; course_id: string; position: number };
type Lesson = { id: string; section_id: string; slug: string; position: number; status: string };
type Progress = { lesson_id: string; progress_percent: number | string; completed_at: string | null; last_viewed_at: string };
type Resource = { id: string; lesson_id: string };

async function loadStudentDashboard(userId: string) {
  const supabase = await createClient();
  const { data: enrollmentRows, error: enrollmentError } = await supabase
    .from("course_enrollments")
    .select("id,course_id,status,enrolled_at,completed_at")
    .eq("student_id", userId)
    .in("status", ["active", "completed"])
    .order("enrolled_at", { ascending: false })
    .limit(500);

  const enrollments = (enrollmentRows ?? []) as Enrollment[];
  const courseIds = [...new Set(enrollments.map((record) => record.course_id))];
  if (enrollmentError || courseIds.length === 0) {
    return { courses: [], loadError: Boolean(enrollmentError) };
  }

  const [{ data: courseRows, error: courseError }, { data: sectionRows, error: sectionError }] = await Promise.all([
    supabase.from("courses").select("id,title_ar,title_en,description_ar,description_en,slug,status").in("id", courseIds).eq("status", "published").limit(500),
    supabase.from("course_sections").select("id,course_id,position").in("course_id", courseIds).order("position", { ascending: true }).limit(1000)
  ]);
  const courses = (courseRows ?? []) as Course[];
  const sections = (sectionRows ?? []) as Section[];
  const sectionIds = sections.map((section) => section.id);
  const sectionPosition = new Map(sections.map((section) => [section.id, section.position]));
  let lessons: Lesson[] = [];
  let progressRows: Progress[] = [];
  let resources: Resource[] = [];
  let detailError = false;

  if (sectionIds.length) {
    const { data, error } = await supabase.from("course_lessons").select("id,section_id,slug,position,status").in("section_id", sectionIds).eq("status", "published").order("position", { ascending: true }).limit(2000);
    lessons = (data ?? []) as Lesson[];
    lessons.sort((a, b) => (sectionPosition.get(a.section_id) ?? 0) - (sectionPosition.get(b.section_id) ?? 0) || a.position - b.position);
    detailError ||= Boolean(error);
  }
  const lessonIds = lessons.map((lesson) => lesson.id);
  if (lessonIds.length) {
    const [{ data: progressData, error: progressError }, { data: resourceData, error: resourceError }] = await Promise.all([
      supabase.from("learning_progress").select("lesson_id,progress_percent,completed_at,last_viewed_at").eq("student_id", userId).in("lesson_id", lessonIds).order("last_viewed_at", { ascending: false }).limit(5000),
      supabase.from("lesson_resources").select("id,lesson_id").in("lesson_id", lessonIds).limit(5000)
    ]);
    progressRows = (progressData ?? []) as Progress[];
    resources = (resourceData ?? []) as Resource[];
    detailError ||= Boolean(progressError || resourceError);
  }

  const sectionCourse = new Map(sections.map((section) => [section.id, section.course_id]));
  const progressByLesson = new Map<string, Progress>();
  for (const progress of progressRows) {
    if (!progressByLesson.has(progress.lesson_id)) progressByLesson.set(progress.lesson_id, progress);
  }
  const lessonCourse = new Map<string, string>();
  const lessonSlugById = new Map<string, string>();
  for (const lesson of lessons) {
    const courseId = sectionCourse.get(lesson.section_id);
    if (!courseId) continue;
    lessonCourse.set(lesson.id, courseId);
    lessonSlugById.set(lesson.id, lesson.slug);
  }

  const completedLessonIds = new Set<string>();
  for (const [lessonId, progress] of progressByLesson) {
    if (progress.completed_at || Number(progress.progress_percent) >= 100) completedLessonIds.add(lessonId);
  }
  const resourceCountByCourse = new Map<string, number>();
  for (const resource of resources) {
    const courseId = lessonCourse.get(resource.lesson_id);
    if (courseId) resourceCountByCourse.set(courseId, (resourceCountByCourse.get(courseId) ?? 0) + 1);
  }

  const visibleCourseIds = new Set(courses.map((course) => course.id));
  const cards = enrollments.flatMap((enrollment) => {
    const course = courses.find((item) => item.id === enrollment.course_id);
    if (!course || !visibleCourseIds.has(enrollment.course_id)) return [];
    const courseLessons = lessons.filter((lesson) => lessonCourse.get(lesson.id) === course.id);
    const completedForCourse = courseLessons.filter((lesson) => completedLessonIds.has(lesson.id)).length;
    const progressValues = courseLessons.map((lesson) => Number(progressByLesson.get(lesson.id)?.progress_percent ?? 0));
    const progress = courseLessons.length === 0 ? 0 : enrollment.status === "completed" ? 100 : Math.round(progressValues.reduce((sum, value) => sum + value, 0) / courseLessons.length);
    const resumable = courseLessons
      .filter((lesson) => Number(progressByLesson.get(lesson.id)?.progress_percent ?? 0) < 100 && !progressByLesson.get(lesson.id)?.completed_at)
      .sort((a, b) => (progressByLesson.get(b.id)?.last_viewed_at ?? "").localeCompare(progressByLesson.get(a.id)?.last_viewed_at ?? ""));
    const firstIncomplete = courseLessons.find((lesson) => !completedLessonIds.has(lesson.id));
    const selectedLesson = resumable[0] ?? firstIncomplete ?? courseLessons[0];
    return [{
      id: course.id,
      title_ar: course.title_ar,
      title_en: course.title_en,
      description_ar: course.description_ar,
      description_en: course.description_en,
      slug: course.slug,
      enrolledAt: enrollment.enrolled_at,
      status: enrollment.status === "completed" ? "completed" as const : "active" as const,
      lessonCount: courseLessons.length,
      resourceCount: resourceCountByCourse.get(course.id) ?? 0,
      progress,
      completedLessons: completedForCourse,
      lessonSlug: selectedLesson ? lessonSlugById.get(selectedLesson.id) ?? null : null
    }];
  });

  return {
    courses: cards,
    loadError: Boolean(courseError || sectionError || detailError)
  };
}

async function loadInstructorDashboard(userId: string) {
  const supabase = await createClient();
  const { data: assignmentRows, error: assignmentError } = await supabase
    .from("course_teachers")
    .select("course_id")
    .eq("teacher_id", userId)
    .limit(500);

  if (assignmentError) return { courses: [] as InstructorDashboardCourse[], loadError: true, analytics: await loadTeacherAnalytics([]) };
  const courseIds = [...new Set((assignmentRows ?? []).map((row) => row.course_id as string))];
  if (courseIds.length === 0) return { courses: [] as InstructorDashboardCourse[], loadError: false, analytics: await loadTeacherAnalytics([]) };

  const { data: courseRows, error: courseError } = await supabase
    .from("courses")
    .select("id,title_ar,title_en,slug,category_ar,category_en,level_ar,level_en,status,updated_at")
    .in("id", courseIds)
    .order("updated_at", { ascending: false })
    .limit(500);

  const analytics = await loadTeacherAnalytics(courseIds);

  return {
    courses: (courseRows ?? []) as InstructorDashboardCourse[],
    loadError: Boolean(courseError),
    analytics
  };
}

export default async function DashboardPage() {
  const user = await requireUser();
  if (user.roles.includes("admin")) redirect("/admin");
  if (user.roles.includes("teacher")) {
    const data = await loadInstructorDashboard(user.id);
    return <InstructorDashboard userId={user.id} email={user.email} displayName={user.displayName} locale={user.preferredLanguage} {...data} />;
  }

  if (user.roles.includes("student")) {
    const data = await loadStudentDashboard(user.id);
    return <StudentDashboard userId={user.id} email={user.email} displayName={user.displayName} locale={user.preferredLanguage} {...data} />;
  }

  redirect("/");
}
