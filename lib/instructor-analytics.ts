import { createClient } from "@/lib/supabase/server";

/**
 * Teacher analytics — server-side loader for the instructor dashboard.
 *
 * What a teacher can actually read (verified against the repo migrations
 * and the live RLS audit in docs/rls-audit-2026-11-23.md):
 *
 * - exams + exam_attempts: readable via `exams_manager_manage` and
 *   `exam_attempts_manager_read` (20261124101500), gated by
 *   `private.can_manage_course()` — so exam pass rates ARE computable.
 *   Passed = status 'graded' AND score_percent >= the exam's
 *   pass_percent (the same rule `submit_exam_attempt` uses; there is no
 *   stored `passed` column). LIVE-CONFIRMED 2026-11-30 ~01:36 EET:
 *   exam_attempts_manager_read (SELECT) exists in live pg_policies, so
 *   these queries WILL return rows live (batch 2 §9 worry resolved).
 * - assignments + assignment_submissions: readable via
 *   `assignments_manager_manage` and `submissions_manager_read`
 *   (20261124101500), so the grading queue (grade IS NULL) IS
 *   computable. LIVE-CONFIRMED 2026-11-30 ~01:36 EET:
 *   submissions_manager_read (SELECT) exists live, plus
 *   assignments_manager_manage (ALL) and assignments_public_read.
 * - course_enrollments + learning_progress: readable via the manager-read
 *   policies `course_enrollments_manager_read` /
 *   `learning_progress_manager_read` (staged migration
 *   20261130090000, gated by `private.can_manage_course()` — the same gate
 *   as exam_attempts_manager_read / submissions_manager_read), so per-course
 *   enrollment counts and completion rates ARE computable from the teacher
 *   session. The policies are SELECT-only: a manager cannot write
 *   enrollment or progress rows through the API. They must be applied
 *   before these numbers are real — until then the queries below return
 *   RLS-filtered (empty) rows, not an error, so a zero before the migration
 *   lands must not be read as "no enrollments".
 *   Confirmed learning_progress columns: id, lesson_id, student_id,
 *   progress_percent (default 0), completed_at, last_viewed_at,
 *   updated_at — no course_id/section_id, so the join is lesson_id →
 *   course_lessons → course_sections → course_id. The loader does that
 *   join in stepwise plain queries (sections → published lessons →
 *   progress rows) instead of PostgREST embedding, so it never depends on
 *   FK detection. Completion rule (same as the student dashboard and
 *   submit_exam_attempt): a lesson is complete when completed_at IS NOT
 *   NULL OR progress_percent >= 100. A student counts as course-complete
 *   when they completed every published lesson of the course, or when
 *   their enrollment status is 'completed' (the student dashboard's own
 *   100% rule). A course with no published lessons can only complete via
 *   the enrollment status.
 * - profiles: readable by the owner or an admin only, so no student
 *   names appear in any drill-down — rows carry course/exam/assignment
 *   titles, counts and dates only.
 */

export type TeacherAnalyticsExamRow = {
  examId: string;
  courseId: string;
  titleAr: string;
  titleEn: string;
  passPercent: number;
  status: string;
  graded: number;
  passed: number;
  totalAttempts: number;
};

export type TeacherAnalyticsCourseRow = {
  courseId: string;
  exams: number;
  assignments: number;
  graded: number;
  passed: number;
  totalAttempts: number;
  ungraded: number;
  /** Distinct enrolled students (status active/completed). */
  enrolled: number;
  /** Enrolled students who completed the course (see header comment). */
  completed: number;
  /** completed / enrolled as a percent, or null when nobody is enrolled. */
  completionRate: number | null;
  /** Published lessons in the course (the completion denominator). */
  totalLessons: number;
};

export type TeacherAnalyticsQueueRow = {
  assignmentId: string;
  courseId: string;
  titleAr: string;
  titleEn: string;
  ungraded: number;
  oldestSubmittedAt: string | null;
};

export type TeacherAnalyticsData = {
  /** Courses the teacher is assigned to (the analytics scope). */
  courseCount: number;
  /** One row per exam in those courses, with attempt aggregates. */
  exams: TeacherAnalyticsExamRow[];
  /** One row per assigned course, even when it has no data yet. */
  courses: TeacherAnalyticsCourseRow[];
  /** Assignments with submissions still awaiting grading (grade IS NULL). */
  queue: TeacherAnalyticsQueueRow[];
  totals: {
    exams: number;
    assignments: number;
    graded: number;
    passed: number;
    totalAttempts: number;
    ungraded: number;
    /** Sum of per-course enrolled students (a student in two courses counts twice). */
    enrolled: number;
    /** Sum of per-course completed students. */
    completed: number;
  };
  /** Overall pass rate (passed / graded), or null when nothing is graded yet. */
  passRate: number | null;
  /** Overall completion rate (completed / enrolled), or null when nobody is enrolled. */
  completionRate: number | null;
  /** Per-source query failures; a failed source shows as unavailable, never as zero. */
  loadError: {
    exams: boolean;
    attempts: boolean;
    assignments: boolean;
    submissions: boolean;
    enrollments: boolean;
    /** Covers the sections → lessons → progress mapping chain. */
    progress: boolean;
  };
};

type ExamRow = {
  id: string;
  course_id: string;
  title_ar: string;
  title_en: string;
  pass_percent: number | string;
  status: string;
};

type AttemptRow = {
  id: string;
  exam_id: string;
  status: string;
  score_percent: number | string | null;
};

type AssignmentRow = {
  id: string;
  course_id: string;
  title_ar: string;
  title_en: string;
  status: string;
};

type SubmissionRow = {
  id: string;
  assignment_id: string;
  status: string;
  grade: number | string | null;
  submitted_at: string | null;
  attempt_number: number;
};

type EnrollmentRow = {
  course_id: string;
  student_id: string;
  status: string;
};

type SectionRow = {
  id: string;
  course_id: string;
};

type LessonRow = {
  id: string;
  section_id: string;
  status: string;
};

type ProgressRow = {
  lesson_id: string;
  student_id: string;
  progress_percent: number | string | null;
  completed_at: string | null;
};

export function emptyTeacherAnalytics(courseCount = 0): TeacherAnalyticsData {
  return {
    courseCount,
    exams: [],
    courses: [],
    queue: [],
    totals: { exams: 0, assignments: 0, graded: 0, passed: 0, totalAttempts: 0, ungraded: 0, enrolled: 0, completed: 0 },
    passRate: null,
    completionRate: null,
    loadError: { exams: false, attempts: false, assignments: false, submissions: false, enrollments: false, progress: false }
  };
}

export async function loadTeacherAnalytics(courseIds: string[]): Promise<TeacherAnalyticsData> {
  if (courseIds.length === 0) return emptyTeacherAnalytics(0);

  const supabase = await createClient();
  const empty = emptyTeacherAnalytics(courseIds.length);

  const [
    { data: examRows, error: examsError },
    { data: assignmentRows, error: assignmentsError },
    { data: enrollmentRows, error: enrollmentsError },
    { data: sectionRows, error: sectionsError }
  ] = await Promise.all([
    supabase
      .from("exams")
      .select("id,course_id,title_ar,title_en,pass_percent,status")
      .in("course_id", courseIds)
      .limit(500),
    supabase
      .from("assignments")
      .select("id,course_id,title_ar,title_en,status")
      .in("course_id", courseIds)
      .limit(500),
    // Manager-read policy course_enrollments_manager_read (20261130090000):
    // only rows of the teacher's own courses are visible. Only active /
    // completed enrollments count; withdrawn never counts as enrolled.
    supabase
      .from("course_enrollments")
      .select("course_id,student_id,status")
      .in("course_id", courseIds)
      .in("status", ["active", "completed"])
      .limit(5000),
    // Sections map lessons to courses (learning_progress has no
    // course_id). Readable via the existing course_sections_manager_manage
    // policy (FOR ALL, incl. SELECT) — no new migration needed for this.
    supabase
      .from("course_sections")
      .select("id,course_id")
      .in("course_id", courseIds)
      .limit(1000)
  ]);

  const exams = (examRows ?? []) as ExamRow[];
  const assignments = (assignmentRows ?? []) as AssignmentRow[];
  const enrollments = (enrollmentRows ?? []) as EnrollmentRow[];
  const sections = (sectionRows ?? []) as SectionRow[];
  const examIds = exams.map((exam) => exam.id);
  const assignmentIds = assignments.map((assignment) => assignment.id);

  let attempts: AttemptRow[] = [];
  let attemptsError = null as unknown;
  if (examIds.length > 0) {
    const result = await supabase
      .from("exam_attempts")
      .select("id,exam_id,status,score_percent")
      .in("exam_id", examIds)
      .limit(5000);
    attempts = (result.data ?? []) as AttemptRow[];
    attemptsError = result.error;
  }

  let submissions: SubmissionRow[] = [];
  let submissionsError = null as unknown;
  if (assignmentIds.length > 0) {
    const result = await supabase
      .from("assignment_submissions")
      .select("id,assignment_id,status,grade,submitted_at,attempt_number")
      .in("assignment_id", assignmentIds)
      .limit(5000);
    submissions = (result.data ?? []) as SubmissionRow[];
    submissionsError = result.error;
  }

  // Lesson-completion chain (stepwise plain queries, no PostgREST
  // embedding): sections of these courses → their published lessons →
  // progress rows for those lessons. Draft lessons are excluded: a student
  // cannot complete a lesson that is not published (same filter the
  // student dashboard uses). Progress rows are visible via the manager-read
  // policy learning_progress_manager_read (20261130090000). Any failure in
  // this chain marks progress as failed, so completion never shows as 0
  // for a failed query.
  const sectionCourse = new Map(sections.map((section) => [section.id, section.course_id]));
  const sectionIds = sections.map((section) => section.id);
  let lessons: LessonRow[] = [];
  let lessonsError = null as unknown;
  if (sectionIds.length > 0) {
    const result = await supabase
      .from("course_lessons")
      .select("id,section_id,status")
      .in("section_id", sectionIds)
      .eq("status", "published")
      .limit(2000);
    lessons = (result.data ?? []) as LessonRow[];
    lessonsError = result.error;
  }

  const lessonCourse = new Map<string, string>();
  for (const lesson of lessons) {
    const courseId = sectionCourse.get(lesson.section_id);
    if (courseId) lessonCourse.set(lesson.id, courseId);
  }
  const lessonIds = lessons.map((lesson) => lesson.id);

  let progressRows: ProgressRow[] = [];
  let progressError = null as unknown;
  if (lessonIds.length > 0) {
    const result = await supabase
      .from("learning_progress")
      .select("lesson_id,student_id,progress_percent,completed_at")
      .in("lesson_id", lessonIds)
      .limit(5000);
    progressRows = (result.data ?? []) as ProgressRow[];
    progressError = result.error;
  }
  const progressFailed = Boolean(sectionsError || lessonsError || progressError);

  const examById = new Map(exams.map((exam) => [exam.id, exam]));
  const assignmentById = new Map(assignments.map((assignment) => [assignment.id, assignment]));

  // Per-exam aggregates: graded = status 'graded'; passed = graded and
  // score_percent >= the exam's pass_percent (submit_exam_attempt rule).
  const examStats = new Map<string, { graded: number; passed: number; totalAttempts: number }>();
  for (const exam of exams) examStats.set(exam.id, { graded: 0, passed: 0, totalAttempts: 0 });
  for (const attempt of attempts) {
    const stats = examStats.get(attempt.exam_id);
    if (!stats) continue;
    stats.totalAttempts += 1;
    if (attempt.status !== "graded") continue;
    stats.graded += 1;
    const exam = examById.get(attempt.exam_id);
    const score = attempt.score_percent === null ? null : Number(attempt.score_percent);
    if (exam && score !== null && !Number.isNaN(score) && score >= Number(exam.pass_percent)) {
      stats.passed += 1;
    }
  }

  const examRowsOut: TeacherAnalyticsExamRow[] = exams.map((exam) => {
    const stats = examStats.get(exam.id) ?? { graded: 0, passed: 0, totalAttempts: 0 };
    return {
      examId: exam.id,
      courseId: exam.course_id,
      titleAr: exam.title_ar,
      titleEn: exam.title_en,
      passPercent: Number(exam.pass_percent),
      status: exam.status,
      graded: stats.graded,
      passed: stats.passed,
      totalAttempts: stats.totalAttempts
    };
  });

  // Grading queue: submissions whose grade IS NULL, grouped by assignment.
  const queueByAssignment = new Map<string, { ungraded: number; oldestSubmittedAt: string | null }>();
  for (const submission of submissions) {
    if (submission.grade !== null) continue;
    const entry = queueByAssignment.get(submission.assignment_id) ?? { ungraded: 0, oldestSubmittedAt: null };
    entry.ungraded += 1;
    if (submission.submitted_at && (!entry.oldestSubmittedAt || submission.submitted_at < entry.oldestSubmittedAt)) {
      entry.oldestSubmittedAt = submission.submitted_at;
    }
    queueByAssignment.set(submission.assignment_id, entry);
  }
  const queue: TeacherAnalyticsQueueRow[] = [...queueByAssignment.entries()]
    .map(([assignmentId, entry]) => {
      const assignment = assignmentById.get(assignmentId);
      return {
        assignmentId,
        courseId: assignment?.course_id ?? "",
        titleAr: assignment?.title_ar ?? "",
        titleEn: assignment?.title_en ?? "",
        ungraded: entry.ungraded,
        oldestSubmittedAt: entry.oldestSubmittedAt
      };
    })
    .sort((a, b) => (a.oldestSubmittedAt ?? "").localeCompare(b.oldestSubmittedAt ?? ""));

  // Enrollments + completion per course. A lesson is complete when
  // completed_at IS NOT NULL OR progress_percent >= 100 (student
  // dashboard / submit_exam_attempt rule). A student is course-complete
  // when they completed every published lesson of the course, or when
  // their enrollment status is 'completed'. Distinct students only: one
  // progress row per (student, lesson) pair is counted, and a student with
  // several enrollments in the same course counts once.
  const completedLessonKeys = new Set<string>();
  for (const row of progressRows) {
    if (row.completed_at || Number(row.progress_percent ?? 0) >= 100) {
      completedLessonKeys.add(`${row.student_id}:${row.lesson_id}`);
    }
  }
  const publishedLessonsByCourse = new Map<string, string[]>();
  for (const lesson of lessons) {
    const courseId = lessonCourse.get(lesson.id);
    if (!courseId) continue;
    const list = publishedLessonsByCourse.get(courseId) ?? [];
    list.push(lesson.id);
    publishedLessonsByCourse.set(courseId, list);
  }
  const enrollmentByCourse = new Map<string, { students: Set<string>; completedStatus: Set<string> }>();
  for (const enrollment of enrollments) {
    const entry = enrollmentByCourse.get(enrollment.course_id) ?? { students: new Set<string>(), completedStatus: new Set<string>() };
    entry.students.add(enrollment.student_id);
    if (enrollment.status === "completed") entry.completedStatus.add(enrollment.student_id);
    enrollmentByCourse.set(enrollment.course_id, entry);
  }
  const enrollmentStats = new Map<string, { enrolled: number; completed: number; completionRate: number | null; totalLessons: number }>();
  for (const courseId of courseIds) {
    const entry = enrollmentByCourse.get(courseId);
    const students = entry ? [...entry.students] : [];
    const courseLessons = publishedLessonsByCourse.get(courseId) ?? [];
    let completed = 0;
    for (const studentId of students) {
      if (entry?.completedStatus.has(studentId)) {
        completed += 1;
        continue;
      }
      if (courseLessons.length > 0 && courseLessons.every((lessonId) => completedLessonKeys.has(`${studentId}:${lessonId}`))) {
        completed += 1;
      }
    }
    enrollmentStats.set(courseId, {
      enrolled: students.length,
      completed,
      completionRate: students.length === 0 ? null : Math.round((completed / students.length) * 100),
      totalLessons: courseLessons.length
    });
  }

  // Per-course rollups (one row per assigned course, even with no data).
  const courseRows: TeacherAnalyticsCourseRow[] = courseIds.map((courseId) => {
    const courseExams = examRowsOut.filter((exam) => exam.courseId === courseId);
    const courseAssignments = assignments.filter((assignment) => assignment.course_id === courseId);
    const ungraded = queue
      .filter((row) => row.courseId === courseId)
      .reduce((sum, row) => sum + row.ungraded, 0);
    const enrollment = enrollmentStats.get(courseId) ?? { enrolled: 0, completed: 0, completionRate: null, totalLessons: 0 };
    return {
      courseId,
      exams: courseExams.length,
      assignments: courseAssignments.length,
      graded: courseExams.reduce((sum, exam) => sum + exam.graded, 0),
      passed: courseExams.reduce((sum, exam) => sum + exam.passed, 0),
      totalAttempts: courseExams.reduce((sum, exam) => sum + exam.totalAttempts, 0),
      ungraded,
      enrolled: enrollment.enrolled,
      completed: enrollment.completed,
      completionRate: enrollment.completionRate,
      totalLessons: enrollment.totalLessons
    };
  });
  const totals = {
    exams: exams.length,
    assignments: assignments.length,
    graded: examRowsOut.reduce((sum, exam) => sum + exam.graded, 0),
    passed: examRowsOut.reduce((sum, exam) => sum + exam.passed, 0),
    totalAttempts: examRowsOut.reduce((sum, exam) => sum + exam.totalAttempts, 0),
    ungraded: queue.reduce((sum, row) => sum + row.ungraded, 0),
    enrolled: courseRows.reduce((sum, row) => sum + row.enrolled, 0),
    completed: courseRows.reduce((sum, row) => sum + row.completed, 0)
  };

  return {
    ...empty,
    exams: examRowsOut,
    courses: courseRows,
    queue,
    totals,
    passRate: totals.graded === 0 ? null : Math.round((totals.passed / totals.graded) * 100),
    completionRate: totals.enrolled === 0 ? null : Math.round((totals.completed / totals.enrolled) * 100),
    loadError: {
      exams: Boolean(examsError),
      attempts: Boolean(attemptsError),
      assignments: Boolean(assignmentsError),
      submissions: Boolean(submissionsError),
      enrollments: Boolean(enrollmentsError),
      progress: progressFailed
    }
  };
}
