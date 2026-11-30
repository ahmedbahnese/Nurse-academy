"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireCourseManager } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

function text(formData: FormData, key: string, max = 5000) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}
function uuid(value: string) { return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value); }
function back(courseId: string, status: string): never { redirect(`/dashboard/instructor/courses/${courseId}/exams/grading?status=${status}`); }

/**
 * Manual essay grading. The ONLY write path for essay scores is the
 * SECURITY DEFINER RPC public.grade_essay_answer() (staged migration
 * 20261130030000_grade_essay): it validates the score against the
 * question's points, checks private.can_manage_course() for the exam's
 * course, stores the grade inside the attempt's answers entry, and
 * recomputes score_percent / pass / certificate server-side. No score is
 * ever written from this action (or anywhere else) directly to the
 * exam_attempts table — students cannot write their own scores.
 */
export async function gradeEssayAnswerAction(formData: FormData) {
  await requireCourseManager();
  const courseId = text(formData, "course_id", 80);
  const attemptId = text(formData, "attempt_id", 80);
  const questionId = text(formData, "question_id", 80);
  const scoreRaw = text(formData, "score", 20);
  const feedback = text(formData, "feedback", 5000);
  if (!uuid(courseId) || !uuid(attemptId) || !uuid(questionId)) back(courseId, "invalid");
  const score = Number(scoreRaw);
  if (scoreRaw === "" || !Number.isFinite(score) || score < 0) back(courseId, "invalid-score");
  const supabase = await createClient();
  const { error } = await supabase.rpc("grade_essay_answer", {
    p_attempt_id: attemptId,
    p_question_id: questionId,
    p_score: score,
    p_feedback: feedback
  });
  if (error) {
    const message = error.message ?? "";
    if (message.includes("invalid_score") || message.includes("invalid_feedback")) back(courseId, "invalid-score");
    if (message.includes("forbidden")) back(courseId, "forbidden");
    if (message.includes("attempt_not_gradable") || message.includes("not_essay")) back(courseId, "not-gradable");
    if (message.includes("attempt_not_found") || message.includes("question_not_found") || message.includes("exam_not_found")) back(courseId, "not-found");
    back(courseId, "grade-error");
  }
  revalidatePath(`/dashboard/instructor/courses/${courseId}/exams/grading`);
  revalidatePath(`/dashboard/instructor/courses/${courseId}/exams`);
  back(courseId, "graded");
}
