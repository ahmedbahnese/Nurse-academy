// Course content navigator — Batch 8.
//
// Pure helper that turns the course's sections + lessons (+ the student's
// completed lesson ids) into the structure the lesson-page navigator
// renders. No Supabase, no React: unit-tested in tests/course-nav.test.ts.
//
// Lesson states:
// - "current"   — the lesson being viewed right now.
// - "completed" — learning_progress has completed_at or progress >= 100.
// - "todo"      — published, not completed, not current.
// Every published lesson is openable for an enrolled student; there is no
// "locked" state here — the enrollment gate lives on the lesson page itself.

export type CourseNavLessonInput = {
  id: string;
  section_id: string;
  slug: string;
  position: number;
  title_ar: string;
  title_en: string;
  duration_minutes: number | null;
};

export type CourseNavSectionInput = {
  id: string;
  position: number;
  title_ar: string;
  title_en: string;
};

export type CourseNavLesson = CourseNavLessonInput & {
  state: "current" | "completed" | "todo";
  /** Checklist row (Moodle-style): "none" when the lesson has no items. */
  checklistTotal: number;
  checklistDone: number;
  checklistState: "completed" | "todo" | "none";
  /** Exam row: "none" when the lesson has no published exam. */
  examState: "passed" | "todo" | "none";
  examTitleAr: string;
  examTitleEn: string;
  /**
   * Real progress fraction 0..1 (Batch 18): a completed lesson counts 1;
   * an unfinished lesson counts its ticked checklist share
   * (checklistDone/checklistTotal) when it has a checklist, else 0.
   * This is what makes partial work (e.g. 9/27 items) move the course
   * percentage instead of looking stuck at the completed-lesson count.
   */
  progressFraction: number;
};

export type CourseNavExtras = {
  /** lessonId → { total items, ticked items } for the lesson checklists. */
  checklist?: ReadonlyMap<string, { total: number; done: number }>;
  /** lessonId → the lesson's published exam + whether the student passed it. */
  exams?: ReadonlyMap<string, { title_ar: string; title_en: string; passed: boolean }>;
};

export type CourseNavSection = CourseNavSectionInput & {
  lessons: CourseNavLesson[];
  completedCount: number;
};

export type CourseNav = {
  sections: CourseNavSection[];
  totalLessons: number;
  completedTotal: number;
  /**
   * Course progress percent 0..100 (Batch 18): the average of every
   * lesson's progressFraction, so ticked checklist items count even
   * before the lesson is marked complete. 0 when there are no lessons.
   */
  progressPercent: number;
  currentIndex: number; // -1 when the current slug matches no lesson
  previousSlug: string | null;
  nextSlug: string | null;
};

export function buildCourseNav(
  sections: CourseNavSectionInput[],
  lessons: CourseNavLessonInput[],
  completedLessonIds: ReadonlySet<string> | readonly string[],
  currentSlug: string | null,
  extras: CourseNavExtras = {}
): CourseNav {
  const completed = completedLessonIds instanceof Set ? completedLessonIds : new Set(completedLessonIds);
  const orderedSections = [...sections].sort((a, b) => a.position - b.position);
  const sectionPosition = new Map(orderedSections.map((section) => [section.id, section.position]));
  const orderedLessons = [...lessons].sort(
    (a, b) =>
      (sectionPosition.get(a.section_id) ?? 0) - (sectionPosition.get(b.section_id) ?? 0) ||
      a.position - b.position
  );

  const flat: CourseNavLesson[] = orderedLessons.map((lesson) => {
    const checklist = extras.checklist?.get(lesson.id);
    const checklistTotal = checklist?.total ?? 0;
    const checklistDone = Math.min(checklist?.done ?? 0, checklistTotal);
    const exam = extras.exams?.get(lesson.id);
    const isCompleted = completed.has(lesson.id);
    return {
      // Explicit fields only — NEVER spread the lesson row. Callers select
      // extra columns server-side (course_lessons.checklist for the item
      // counts), and this nav object is passed to client components, so a
      // spread serialised every checklist item text into the public
      // course-page payload for guests (audit H2, 2026-12-24).
      id: lesson.id,
      section_id: lesson.section_id,
      slug: lesson.slug,
      position: lesson.position,
      title_ar: lesson.title_ar,
      title_en: lesson.title_en,
      duration_minutes: lesson.duration_minutes,
      state: lesson.slug === currentSlug ? "current" : isCompleted ? "completed" : "todo",
      checklistTotal,
      checklistDone,
      checklistState: checklistTotal === 0 ? "none" : checklistDone >= checklistTotal ? "completed" : "todo",
      examState: !exam ? "none" : exam.passed ? "passed" : "todo",
      examTitleAr: exam?.title_ar ?? "",
      examTitleEn: exam?.title_en ?? "",
      progressFraction: isCompleted ? 1 : checklistTotal > 0 ? checklistDone / checklistTotal : 0
    };
  });

  const sectionsOut: CourseNavSection[] = orderedSections.map((section) => {
    const sectionLessons = flat.filter((lesson) => lesson.section_id === section.id);
    return {
      id: section.id,
      position: section.position,
      title_ar: section.title_ar,
      title_en: section.title_en,
      lessons: sectionLessons,
      completedCount: sectionLessons.filter((lesson) => lesson.state === "completed").length
    };
  });

  const currentIndex = flat.findIndex((lesson) => lesson.slug === currentSlug);
  return {
    sections: sectionsOut,
    totalLessons: flat.length,
    completedTotal: flat.filter((lesson) => lesson.state === "completed").length,
    progressPercent:
      flat.length === 0
        ? 0
        : Math.round((flat.reduce((sum, lesson) => sum + lesson.progressFraction, 0) / flat.length) * 100),
    currentIndex,
    previousSlug: currentIndex > 0 ? flat[currentIndex - 1].slug : null,
    nextSlug: currentIndex >= 0 && currentIndex < flat.length - 1 ? flat[currentIndex + 1].slug : null
  };
}
