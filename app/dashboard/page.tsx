import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { addDays, dayStreak, overallProgress, weeklyActivity, type OverallProgress } from "@/lib/learning-stats";
import { createClient } from "@/lib/supabase/server";
import { parseChecklist } from "@/lib/checklist";
import { sortCoursesByPhase } from "@/lib/course-order";
import type { ManagedCourse } from "@/lib/supabase/types";
import { StudentDashboard } from "@/components/student-dashboard";
import { InstructorDashboard, type InstructorDashboardCourse } from "@/components/instructor-dashboard";
import { loadTeacherAnalytics } from "@/lib/instructor-analytics";
import { createSeoMetadata } from "@/lib/seo";
import { deriveExamResult, loadEssayQuestionIds } from "@/lib/exam-result";

export const metadata: Metadata = createSeoMetadata({
  title: "لوحة الحساب",
  description: "مساحة حساب خاصة تعرض أدوات وبيانات المستخدم المصرح بها فقط.",
  path: "/dashboard",
  index: false,
  follow: false
});
export const dynamic = "force-dynamic";

type Enrollment = { id: string; course_id: string; status: "active" | "completed"; enrolled_at: string; completed_at: string | null };
type Course = Pick<ManagedCourse, "id" | "title_ar" | "title_en" | "description_ar" | "description_en" | "slug" | "status">;
type Section = { id: string; course_id: string; position: number };
type Lesson = { id: string; section_id: string; slug: string; position: number; status: string; checklist: unknown };
type Progress = { lesson_id: string; progress_percent: number | string; completed_at: string | null; last_viewed_at: string };
type Resource = { id: string; lesson_id: string };

export type StudentCertificateItem = {
  id: string;
  certificateNumber: string;
  courseTitleAr: string;
  courseTitleEn: string;
  courseSlug: string;
  issuedAt: string;
};
export type StudentPlanItem = {
  id: string;
  titleAr: string;
  titleEn: string;
  courseTitleAr: string;
  courseTitleEn: string;
  courseSlug: string;
  dueAt: string;
  submitted: boolean;
};
export type StudentWeeklyActivity = ReturnType<typeof weeklyActivity>;

async function loadUnreadCounts(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string
): Promise<{ unreadMessages: number; unreadNotifications: number; loadError: boolean }> {
  const [{ data: participantRows, error: participantError }, { count: notificationCount, error: notificationError }] = await Promise.all([
    supabase.from("conversation_participants").select("conversation_id").eq("user_id", userId).limit(500),
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", userId).is("read_at", null)
  ]);
  const conversationIds = [...new Set((participantRows ?? []).map((row) => row.conversation_id as string))];
  let unreadMessages = 0;
  let messagesError = Boolean(participantError);
  if (conversationIds.length > 0) {
    const { count, error } = await supabase
      .from("messages")
      .select("id", { count: "exact", head: true })
      .in("conversation_id", conversationIds)
      .neq("sender_id", userId)
      .eq("is_read", false);
    unreadMessages = count ?? 0;
    messagesError ||= Boolean(error);
  }
  return {
    unreadMessages,
    unreadNotifications: notificationCount ?? 0,
    loadError: messagesError || Boolean(notificationError)
  };
}

async function loadStudentDashboard(userId: string) {
  const supabase = await createClient();
  const today = new Date();
  const todayStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate(), 0, 0, 0));
  const monthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1, 0, 0, 0));
  const windowEnd = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 2, 0, 23, 59, 59));
  const weekEnd = addDays(todayStart, 7);

  // Batch 31C wave diet (data/UI unchanged): unread counts only need
  // the user id, so they start now and are awaited at the return —
  // their internal messages wave overlaps everything below instead of
  // blocking the course waves behind it. The catch guard only keeps
  // a counts rejection from going unhandled if an earlier await
  // throws first; every return path still awaits the real promise.
  const countsPromise = loadUnreadCounts(supabase, userId);
  void countsPromise.catch(() => undefined);
  const { data: enrollmentRows, error: enrollmentError } = await supabase
    .from("course_enrollments")
    .select("id,course_id,status,enrolled_at,completed_at")
    .eq("student_id", userId)
    .in("status", ["active", "completed"])
    .order("enrolled_at", { ascending: false })
    .limit(500);

  const enrollments = (enrollmentRows ?? []) as Enrollment[];
  const courseIds = [...new Set(enrollments.map((record) => record.course_id))];
  const emptyWeekly = weeklyActivity([]);
  const emptyOverall: OverallProgress = { percent: 0, completed: 0, total: 0, inProgress: 0, upcoming: 0 };
  if (enrollmentError || courseIds.length === 0) {
    const counts = await countsPromise;
    return {
      courses: [],
      certificates: [] as StudentCertificateItem[],
      examsPassed: 0,
      weekly: emptyWeekly,
      streak: 0,
      overall: emptyOverall,
      plan: [] as StudentPlanItem[],
      dueDates: [] as string[],
      unreadMessages: counts.unreadMessages,
      unreadNotifications: counts.unreadNotifications,
      loadError: Boolean(enrollmentError),
      certificatesError: false,
      examsError: false,
      planError: false,
      countsError: counts.loadError
    };
  }

  // Wave 2: everything keyed only by courseIds/userId, in parallel.
  // Certificates/exams/assignments used to wait behind the
  // lessons/progress chain although they never depended on it.
  const [
    { data: courseRows, error: courseError },
    { data: sectionRows, error: sectionError },
    { data: certificateRows, error: certificateError },
    { data: examRows, error: examError },
    { data: assignmentRows, error: assignmentError }
  ] = await Promise.all([
    supabase.from("courses").select("id,title_ar,title_en,description_ar,description_en,slug,status").in("id", courseIds).eq("status", "published").limit(500),
    supabase.from("course_sections").select("id,course_id,position").in("course_id", courseIds).order("position", { ascending: true }).limit(1000),
    // Real achievements + plan data (all from this student's own records).
    supabase.from("certificates").select("id,certificate_number,course_id,issued_at").eq("student_id", userId).is("revoked_at", null).order("issued_at", { ascending: false }).limit(100),
    supabase.from("exams").select("id,pass_percent").in("course_id", courseIds).limit(500),
    supabase.from("assignments").select("id,course_id,title_ar,title_en,due_at").in("course_id", courseIds).eq("status", "published").gte("due_at", monthStart.toISOString()).lte("due_at", windowEnd.toISOString()).order("due_at", { ascending: true }).limit(100)
  ]);
  const courses = (courseRows ?? []) as Course[];
  const sections = (sectionRows ?? []) as Section[];
  const sectionIds = sections.map((section) => section.id);
  const sectionPosition = new Map(sections.map((section) => [section.id, section.position]));
  const examIds = [...new Set((examRows ?? []).map((row) => row.id as string))];
  const assignmentIds = [...new Set((assignmentRows ?? []).map((row) => row.id as string))];
  // Certificate-course titles: courses already fetched above (published
  // enrollments) are never re-fetched; only certificate courses missing
  // from that set (unpublished or no longer enrolled) need the lookup,
  // which is exactly where the title fallback below reads it.
  const publishedCourseIds = new Set(courses.map((course) => course.id));
  const certificateCourseIds = [...new Set((certificateRows ?? []).map((row) => row.course_id as string))].filter(
    (courseId) => !publishedCourseIds.has(courseId)
  );

  // Wave 3: lessons (need section ids) alongside attempts, submissions,
  // certificate-course titles and essay ids (need exam/assignment ids).
  // Essay ids used to be a lone final wave after all the compute.
  const [
    { data: lessonRows, error: lessonError },
    { data: attemptRows, error: attemptError },
    { data: submissionRows, error: submissionError },
    { data: certificateCourseRows, error: certificateCourseError },
    essayIdsByExam
  ] = await Promise.all([
    sectionIds.length
      ? supabase.from("course_lessons").select("id,section_id,slug,position,status,checklist").in("section_id", sectionIds).eq("status", "published").order("position", { ascending: true }).limit(2000)
      : Promise.resolve({ data: [] as Lesson[], error: null }),
    examIds.length
      ? supabase.from("exam_attempts").select("exam_id,score_percent,status,answers").eq("student_id", userId).in("exam_id", examIds).eq("status", "graded").limit(1000)
      : Promise.resolve({ data: [] as { exam_id: string; score_percent: number | string | null; status: string; answers: unknown }[], error: null }),
    assignmentIds.length
      ? supabase.from("assignment_submissions").select("assignment_id").eq("student_id", userId).in("assignment_id", assignmentIds).limit(500)
      : Promise.resolve({ data: [] as { assignment_id: string }[], error: null }),
    certificateCourseIds.length
      ? supabase.from("courses").select("id,title_ar,title_en,slug").in("id", certificateCourseIds).limit(100)
      : Promise.resolve({ data: [] as { id: string; title_ar: string; title_en: string; slug: string }[], error: null }),
    loadEssayQuestionIds(supabase, examIds)
  ]);
  const examsError = Boolean(examError || attemptError);
  const planError = Boolean(assignmentError || submissionError);
  const certificatesError = Boolean(certificateError || certificateCourseError);

  const lessons = (lessonRows ?? []) as Lesson[];
  lessons.sort((a, b) => (sectionPosition.get(a.section_id) ?? 0) - (sectionPosition.get(b.section_id) ?? 0) || a.position - b.position);
  let progressRows: Progress[] = [];
  let resources: Resource[] = [];
  let checklistDoneByLesson = new Map<string, number>();
  let detailError = Boolean(lessonError);

  // Wave 4: per-lesson detail (needs lesson ids).
  const lessonIds = lessons.map((lesson) => lesson.id);
  if (lessonIds.length) {
    const [{ data: progressData, error: progressError }, { data: resourceData, error: resourceError }, { data: checklistData, error: checklistError }] = await Promise.all([
      supabase.from("learning_progress").select("lesson_id,progress_percent,completed_at,last_viewed_at").eq("student_id", userId).in("lesson_id", lessonIds).order("last_viewed_at", { ascending: false }).limit(5000),
      supabase.from("lesson_resources").select("id,lesson_id").in("lesson_id", lessonIds).limit(5000),
      // Batch 18: ticked checklist items per lesson, so partial progress
      // (e.g. 9/27) moves the course percentage instead of looking stuck.
      supabase.from("lesson_checklist_progress").select("lesson_id,item_id").eq("student_id", userId).in("lesson_id", lessonIds).eq("done", true).limit(5000)
    ]);
    progressRows = (progressData ?? []) as Progress[];
    resources = (resourceData ?? []) as Resource[];
    checklistDoneByLesson = new Map<string, number>();
    for (const row of (checklistData ?? []) as { lesson_id: string; item_id: string }[]) {
      checklistDoneByLesson.set(row.lesson_id, (checklistDoneByLesson.get(row.lesson_id) ?? 0) + 1);
    }
    detailError ||= Boolean(progressError || resourceError || checklistError);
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
  // Batch 18 real progress fraction per lesson — same rule as the course
  // navigator (lib/course-nav.ts): completed = 1; otherwise the ticked
  // checklist share when the lesson has a checklist; otherwise 0.
  const lessonFraction = new Map<string, number>();
  for (const lesson of lessons) {
    if (completedLessonIds.has(lesson.id)) {
      lessonFraction.set(lesson.id, 1);
      continue;
    }
    const total = parseChecklist(lesson.checklist).length;
    const done = Math.min(checklistDoneByLesson.get(lesson.id) ?? 0, total);
    lessonFraction.set(lesson.id, total > 0 ? done / total : 0);
  }
  const resourceCountByCourse = new Map<string, number>();
  for (const resource of resources) {
    const courseId = lessonCourse.get(resource.lesson_id);
    if (courseId) resourceCountByCourse.set(courseId, (resourceCountByCourse.get(courseId) ?? 0) + 1);
  }
  const lastActivityByCourse = new Map<string, string>();
  for (const progress of progressRows) {
    const courseId = lessonCourse.get(progress.lesson_id);
    if (!courseId || !progress.last_viewed_at) continue;
    const current = lastActivityByCourse.get(courseId);
    if (!current || progress.last_viewed_at > current) lastActivityByCourse.set(courseId, progress.last_viewed_at);
  }

  const visibleCourseIds = new Set(courses.map((course) => course.id));
  const cards = sortCoursesByPhase(enrollments.flatMap((enrollment) => {
    const course = courses.find((item) => item.id === enrollment.course_id);
    if (!course || !visibleCourseIds.has(enrollment.course_id)) return [];
    const courseLessons = lessons.filter((lesson) => lessonCourse.get(lesson.id) === course.id);
    const completedForCourse = courseLessons.filter((lesson) => completedLessonIds.has(lesson.id)).length;
    const progressValues = courseLessons.map((lesson) => (lessonFraction.get(lesson.id) ?? 0) * 100);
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
      lessonSlug: selectedLesson ? lessonSlugById.get(selectedLesson.id) ?? null : null,
      lastActivity: lastActivityByCourse.get(course.id) ?? null
    }];
  }));

  // Weekly activity + streak + overall progress — all from the same real
  // learning_progress rows above (no time tracking exists, so no hours).
  const completedAtValues = progressRows.filter((row) => row.completed_at).map((row) => row.completed_at as string);
  const weekly = weeklyActivity(completedAtValues, today);
  const activityDates = progressRows.flatMap((row) => [row.completed_at, row.last_viewed_at].filter((value): value is string => Boolean(value)));
  const streak = dayStreak(activityDates, today);
  const overall = overallProgress(
    lessons.map((lesson) => {
      const row = progressByLesson.get(lesson.id);
      const fraction = lessonFraction.get(lesson.id) ?? 0;
      return {
        completed: completedLessonIds.has(lesson.id),
        started: fraction > 0 || (row != null && (Number(row.progress_percent) > 0 || Boolean(row.completed_at))),
        fraction
      };
    })
  );

  // Exams passed (distinct exams, graded attempts at or above pass mark).
  const passByExam = new Map((examRows ?? []).map((row) => [row.id as string, Number(row.pass_percent ?? 60)]));
  const passedExamIds = new Set<string>();
  // H6: an attempt with ungraded essays is pending grading, never
  // passed/failed by its auto score (deriveExamResult). Essay ids
  // were loaded in wave 3 above.
  for (const attempt of attemptRows ?? []) {
    const result = deriveExamResult({
      status: attempt.status as string,
      scorePercent: attempt.score_percent == null ? null : Number(attempt.score_percent),
      passPercent: passByExam.get(attempt.exam_id as string) ?? 60,
      essayQuestionIds: essayIdsByExam.get(attempt.exam_id as string) ?? [],
      answers: attempt.answers
    });
    if (result.state === "passed") passedExamIds.add(attempt.exam_id as string);
  }

  // Certificates (valid only) with their course titles.
  const courseById = new Map(courses.map((course) => [course.id, course]));
  const certificateCourseById = new Map((certificateCourseRows ?? []).map((row) => [row.id as string, row]));
  const certificates: StudentCertificateItem[] = (certificateRows ?? []).map((row) => {
    const course = courseById.get(row.course_id as string) ?? certificateCourseById.get(row.course_id as string);
    return {
      id: row.id as string,
      certificateNumber: row.certificate_number as string,
      courseTitleAr: course?.title_ar ?? "",
      courseTitleEn: course?.title_en ?? "",
      courseSlug: course?.slug ?? "",
      issuedAt: row.issued_at as string
    };
  });

  // Today's plan: published assignments due within the next 7 days, with
  // a submitted flag when the student already has a submission row.
  const courseTitleById = new Map(courses.map((course) => [course.id, course]));
  const submittedIds = new Set((submissionRows ?? []).map((row) => row.assignment_id as string));
  const plan: StudentPlanItem[] = (assignmentRows ?? [])
    .filter((row) => {
      const due = new Date(row.due_at as string);
      return due >= todayStart && due < weekEnd;
    })
    .map((row) => {
      const course = courseTitleById.get(row.course_id as string) ?? certificateCourseById.get(row.course_id as string);
      return {
        id: row.id as string,
        titleAr: row.title_ar as string,
        titleEn: row.title_en as string,
        courseTitleAr: course?.title_ar ?? "",
        courseTitleEn: course?.title_en ?? "",
        courseSlug: course?.slug ?? "",
        dueAt: row.due_at as string,
        submitted: submittedIds.has(row.id as string)
      };
    });
  const dueDates = [...new Set((assignmentRows ?? []).map((row) => new Date(row.due_at as string).toISOString().slice(0, 10)))].sort();

  const counts = await countsPromise;
  return {
    courses: cards,
    certificates,
    examsPassed: passedExamIds.size,
    weekly,
    streak,
    overall,
    plan,
    dueDates,
    unreadMessages: counts.unreadMessages,
    unreadNotifications: counts.unreadNotifications,
    loadError: Boolean(courseError || sectionError || detailError),
    certificatesError,
    examsError,
    planError,
    countsError: counts.loadError
  };
}

async function loadInstructorDashboard(userId: string) {
  const supabase = await createClient();
  // Batch 31C: unread counts only need the user id — start them beside
  // the course_teachers lookup instead of after it (guard as in the
  // student loader; every return path awaits the real promise, the
  // error path discards it exactly as before).
  const countsPromise = loadUnreadCounts(supabase, userId);
  void countsPromise.catch(() => undefined);
  const { data: assignmentRows, error: assignmentError } = await supabase
    .from("course_teachers")
    .select("course_id")
    .eq("teacher_id", userId)
    .limit(500);

  if (assignmentError) {
    await countsPromise.catch(() => null);
    return { courses: [] as InstructorDashboardCourse[], loadError: true, analytics: await loadTeacherAnalytics([]), unreadMessages: 0, unreadNotifications: 0, upcoming: [] as StudentPlanItem[], upcomingError: false, countsError: false };
  }
  const courseIds = [...new Set((assignmentRows ?? []).map((row) => row.course_id as string))];
  if (courseIds.length === 0) {
    const counts = await countsPromise;
    return { courses: [] as InstructorDashboardCourse[], loadError: false, analytics: await loadTeacherAnalytics([]), unreadMessages: counts.unreadMessages, unreadNotifications: counts.unreadNotifications, upcoming: [] as StudentPlanItem[], upcomingError: false, countsError: counts.loadError };
  }

  const today = new Date();
  const todayStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate(), 0, 0, 0));
  const weekEnd = addDays(todayStart, 7);
  // Analytics only needs courseIds, so its internal waves overlap the
  // courses/counts/due wave instead of starting after it.
  const [{ data: courseRows, error: courseError }, counts, { data: dueRows, error: dueError }, analytics] = await Promise.all([
    supabase
      .from("courses")
      .select("id,title_ar,title_en,slug,category_ar,category_en,level_ar,level_en,status,updated_at")
      .in("id", courseIds)
      .order("updated_at", { ascending: false })
      .limit(500),
    countsPromise,
    supabase.from("assignments").select("id,course_id,title_ar,title_en,due_at").in("course_id", courseIds).eq("status", "published").gte("due_at", todayStart.toISOString()).lt("due_at", weekEnd.toISOString()).order("due_at", { ascending: true }).limit(10),
    loadTeacherAnalytics(courseIds)
  ]);
  const courseById = new Map(((courseRows ?? []) as InstructorDashboardCourse[]).map((course) => [course.id, course]));
  const upcoming: StudentPlanItem[] = (dueRows ?? []).map((row) => {
    const course = courseById.get(row.course_id as string);
    return {
      id: row.id as string,
      titleAr: row.title_ar as string,
      titleEn: row.title_en as string,
      courseTitleAr: course?.title_ar ?? "",
      courseTitleEn: course?.title_en ?? "",
      courseSlug: course?.slug ?? "",
      dueAt: row.due_at as string,
      submitted: false
    };
  });

  return {
    courses: (courseRows ?? []) as InstructorDashboardCourse[],
    loadError: Boolean(courseError),
    analytics,
    unreadMessages: counts.unreadMessages,
    unreadNotifications: counts.unreadNotifications,
    upcoming,
    upcomingError: Boolean(dueError),
    countsError: counts.loadError
  };
}

export default async function DashboardPage() {
  const user = await requireUser();
  // Batch 18: an admin who also holds the student/teacher role must be
  // able to open their own dashboard — the old unconditional redirect
  // locked admin+student accounts out of /dashboard entirely (the
  // "لوحة الطالب" link looped back to /admin). Only a pure admin goes
  // straight to the admin panel. Role-preview narrowing still applies:
  // while previewing, effective roles are the previewed role only.
  if (user.roles.includes("admin") && !user.roles.includes("student") && !user.roles.includes("teacher")) {
    redirect("/admin");
  }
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
