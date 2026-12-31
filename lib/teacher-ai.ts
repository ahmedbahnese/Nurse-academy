/**
 * Teacher AI course builder (Batch 37, Ahmed: «عاوز ai بالنسبة للمدرس
 * يساعده انه ف المحادثة يقدر ينزل الفيديو واسم الدورة ويقدر ينزل
 * اسئلة الامتحان ويعطيه لينك المعاينة كمسودة ويقدر يخليه ينشرها»).
 *
 * Pure helpers only — no DB, no env, no provider calls. The API route
 * (app/api/instructor/ai-builder) owns auth/ownership/quota/writes and
 * reuses the Batch 33 Nurse AI provider layer for suggestions.
 *
 * Binding rules encoded here:
 * - Every write needs an explicit teacher confirmation tap
 *   (confirm === true); chat text alone never writes or publishes.
 * - Exam questions come from the teacher's paste (lib/exam-paste, `*`
 *   marks correct) or from an AI suggestion the teacher edits first —
 *   a correct answer is never invented silently: unmarked questions
 *   are rejected by the parser.
 * - Publish uses the same completeness gate as Batch 33: at least one
 *   lesson, every lesson published with Arabic + English title/content.
 * - Preview links point at the instructor builder/lesson editor, which
 *   require teacher/admin — a draft preview is never public.
 */

import type { ParsedPasteQuestion } from "./exam-paste";

export const TEACHER_AI_ACTIONS = [
  "chat",
  "create_course",
  "add_lesson",
  "add_exam",
  "publish",
  "list_courses",
] as const;
export type TeacherAiAction = (typeof TEACHER_AI_ACTIONS)[number];

export function isTeacherAiAction(value: unknown): value is TeacherAiAction {
  return typeof value === "string" && (TEACHER_AI_ACTIONS as readonly string[]).includes(value);
}

/** Writes (everything except chat/list) require confirm === true. */
export function actionNeedsConfirmation(action: TeacherAiAction): boolean {
  return action !== "chat" && action !== "list_courses";
}

export function isUuid(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
  );
}

export function cleanText(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

/** Draft preview = instructor builder (teacher/admin only, never public). */
export function draftPreviewPath(courseId: string): string {
  return `/dashboard/instructor/courses/${courseId}`;
}
export function lessonPreviewPath(courseId: string, lessonId: string): string {
  return `/dashboard/instructor/courses/${courseId}/lessons/${lessonId}`;
}
export function examPreviewPath(courseId: string): string {
  return `/dashboard/instructor/courses/${courseId}/exams`;
}

export type PublishLessonCheck = {
  title_ar: string;
  title_en: string;
  content_ar: string;
  content_en: string;
  status: string;
};

/**
 * Batch 33 completeness gate, as a pure check so the chat can explain
 * exactly what is missing instead of a bare refusal. Lessons the
 * teacher just added through the chat are drafts; publishing flips
 * complete lessons to published first (see route), so `status` is
 * reported separately from content completeness.
 */
export function publishBlockers(lessons: PublishLessonCheck[]): string[] {
  const blockers: string[] = [];
  if (!lessons.length) blockers.push("لا توجد دروس بعد — أضف درسًا واحدًا على الأقل.");
  lessons.forEach((lesson, index) => {
    const label = lesson.title_ar.trim() || lesson.title_en.trim() || `الدرس ${index + 1}`;
    if (!lesson.title_ar.trim() || !lesson.title_en.trim())
      blockers.push(`«${label}»: العنوان ناقص بالعربية أو الإنجليزية.`);
    if (!lesson.content_ar.trim() || !lesson.content_en.trim())
      blockers.push(`«${label}»: المحتوى ناقص بالعربية أو الإنجليزية.`);
  });
  return blockers;
}

/** Convert parsed paste questions to exam_questions insert rows. */
export function toExamQuestionRows(examId: string, questions: ParsedPasteQuestion[]) {
  return questions.map((question, index) => ({
    exam_id: examId,
    question_type: question.question_type,
    prompt_ar: question.prompt_ar,
    prompt_en: question.prompt_en,
    points: question.points,
    position: index,
    options: question.options,
    answer_key:
      question.question_type === "multiple_choice"
        ? { answers: question.answers }
        : { answer: question.answer },
  }));
}

/**
 * Instruction prefix for the shared Nurse AI provider layer. The
 * assistant only SUGGESTS (titles, descriptions, draft questions in
 * the paste format); the teacher edits and confirms before any write.
 */
export function teacherAiInstruction(message: string): string {
  return [
    "You are helping a nursing teacher build a course draft on Nurse Academy.",
    "Suggest only: course/lesson titles, short descriptions, or draft exam questions when asked.",
    "When suggesting exam questions, use exactly this paste format: question line, then one option per line, correct option prefixed with '* ', blank line between questions. The teacher will review and edit before saving — remind them to verify every correct answer.",
    "Never claim you created, uploaded, or published anything; the teacher confirms each step with a button.",
    "Reply in the teacher's language (Arabic or English), brief and structured.",
    "",
    `Teacher: ${message}`,
  ].join("\n");
}
