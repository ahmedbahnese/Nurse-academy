// Shared course-navigation loader — Batch 9.
//
// Builds the Moodle-style content list (video / checklist / exam rows with
// ✓ for finished items) for a course, from the same data the lesson page
// uses. The course page shows this list BEFORE enrollment (locked rows),
// and the lesson page shows it as the navigator (current lesson marked).
//
// - Sections/lessons/exams are public data (published course only), so
//   they load for every visitor, signed in or not.
// - Progress, checklist ticks and passed exams load only for a signed-in
//   student; visitors get done=0 / passed=false and every row locked.
// - A missing/empty result never throws: the caller hides the list when
//   there are no lessons (e.g. RLS still blocking the read).

import type { SupabaseClient } from "@supabase/supabase-js";
import { parseChecklist } from "./checklist";
import { buildCourseNav, type CourseNav, type CourseNavLessonInput, type CourseNavSectionInput } from "./course-nav";

export type CourseNavLessonRow = CourseNavLessonInput & { checklist?: unknown };

export type CourseNavExamRow = {
  id: string;
  lesson_id: string | null;
  title_ar: string;
  title_en: string;
  pass_percent: number | null;
};

export async function loadCourseNav(
  supabase: SupabaseClient,
  sections: CourseNavSectionInput[],
  lessons: CourseNavLessonRow[],
  exams: CourseNavExamRow[],
  studentId: string | null,
  currentSlug: string | null
): Promise<CourseNav> {
  const lessonIds = lessons.map((lesson) => lesson.id);
  const checklistExtras = new Map(
    lessons.map((lesson) => [lesson.id, { total: parseChecklist(lesson.checklist).length, done: 0 }])
  );

  let completedLessonIds = new Set<string>();
  let passedExamLessonIds = new Set<string>();
  if (studentId && lessonIds.length > 0) {
    const [{ data: allProgressRows }, { data: allChecklistRows }] = await Promise.all([
      supabase
        .from("learning_progress")
        .select("lesson_id,progress_percent,completed_at")
        .eq("student_id", studentId)
        .in("lesson_id", lessonIds)
        .limit(1000),
      supabase
        .from("lesson_checklist_progress")
        .select("lesson_id,item_id")
        .eq("student_id", studentId)
        .in("lesson_id", lessonIds)
        .eq("done", true)
        .limit(1000)
    ]);
    completedLessonIds = new Set(
      (allProgressRows ?? [])
        .filter(
          (row) =>
            (row as { completed_at: string | null; progress_percent: number | null }).completed_at ||
            Number((row as { progress_percent: number | null }).progress_percent ?? 0) >= 100
        )
        .map((row) => (row as { lesson_id: string }).lesson_id)
    );
    const doneCounts = new Map<string, number>();
    for (const row of (allChecklistRows ?? []) as { lesson_id: string; item_id: string }[]) {
      doneCounts.set(row.lesson_id, (doneCounts.get(row.lesson_id) ?? 0) + 1);
    }
    for (const lesson of lessons) {
      const total = checklistExtras.get(lesson.id)?.total ?? 0;
      checklistExtras.set(lesson.id, { total, done: Math.min(doneCounts.get(lesson.id) ?? 0, total) });
    }
    if (exams.length > 0) {
      const { data: attemptRows } = await supabase
        .from("exam_attempts")
        .select("exam_id,score_percent,status")
        .eq("student_id", studentId)
        .in("exam_id", exams.map((exam) => exam.id))
        .limit(500);
      const passedExamIds = new Set(
        (attemptRows ?? [])
          .filter(
            (attempt) =>
              (attempt as { status: string }).status !== "in_progress" &&
              (attempt as { score_percent: number | null }).score_percent !== null
          )
          .filter((attempt) => {
            const exam = exams.find((item) => item.id === (attempt as { exam_id: string }).exam_id);
            return (
              exam &&
              Number((attempt as { score_percent: number | null }).score_percent ?? 0) >= Number(exam.pass_percent ?? 60)
            );
          })
          .map((attempt) => (attempt as { exam_id: string }).exam_id)
      );
      passedExamLessonIds = new Set(
        exams.filter((exam) => exam.lesson_id && passedExamIds.has(exam.id)).map((exam) => exam.lesson_id as string)
      );
    }
  }

  const examExtras = new Map(
    exams
      .filter((exam) => exam.lesson_id)
      .map((exam) => [
        exam.lesson_id as string,
        { title_ar: exam.title_ar, title_en: exam.title_en, passed: passedExamLessonIds.has(exam.lesson_id as string) }
      ])
  );
  return buildCourseNav(sections, lessons, completedLessonIds, currentSlug, {
    checklist: checklistExtras,
    exams: examExtras
  });
}
