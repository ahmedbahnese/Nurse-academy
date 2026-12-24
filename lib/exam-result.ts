// Exam result derivation — Batch 21 (audit H6 + M1, 2026-12-24).
//
// The submit_exam_attempt RPC auto-"grades" an attempt the moment it is
// submitted: essay questions count in the total but earn 0 until a teacher
// grades them (grade_essay_answer writes manual_score into the attempt's
// answers entry). Until the RPC fix in the 2026-12-24 sitting SQL runs
// (status='submitted', score_percent=null while essays are ungraded), the
// stored row claims a final score/pass/fail that is not real yet.
//
// So every student-facing surface derives the result here instead of
// trusting score_percent alone: an attempt with any essay question whose
// answers entry has no numeric manual_score is "pending_grading" — never
// passed, never failed, no score shown, no certificate treated as issued.
// MCQ-only attempts are unchanged. Once the sitting SQL runs, new
// attempts arrive as submitted/null and this derivation agrees with the
// stored row; it also keeps pre-fix attempts honest.

import type { SupabaseClient } from "@supabase/supabase-js";
import { isChecklistComplete, parseChecklist } from "./checklist";

export type ExamResultState = "in_progress" | "pending_grading" | "passed" | "failed" | "expired";

export type ExamResult = {
  state: ExamResultState;
  /** Final score, or null while pending / not yet graded. */
  score: number | null;
  passed: boolean;
  pending: boolean;
  ungradedEssayCount: number;
};

type AnswersShape = Record<string, { manual_score?: unknown } | undefined> | null | undefined;

/** Essay question ids whose answers entry carries no manual grade yet. */
export function ungradedEssayIds(essayQuestionIds: readonly string[], answers: AnswersShape): string[] {
  if (!answers || typeof answers !== "object") return [...essayQuestionIds];
  return essayQuestionIds.filter((id) => typeof answers[id]?.manual_score !== "number");
}

export function deriveExamResult(input: {
  status: string;
  scorePercent: number | null;
  passPercent: number | null | undefined;
  essayQuestionIds?: readonly string[];
  answers?: AnswersShape;
}): ExamResult {
  const { status, scorePercent } = input;
  if (status === "in_progress") {
    return { state: "in_progress", score: null, passed: false, pending: false, ungradedEssayCount: 0 };
  }
  if (status === "expired") {
    return { state: "expired", score: scorePercent, passed: false, pending: false, ungradedEssayCount: 0 };
  }
  const ungraded = ungradedEssayIds(input.essayQuestionIds ?? [], input.answers);
  // Pending manual grading: essays still ungraded, or the (post-fix) RPC
  // stored submitted/null. Never surface the auto score as a result.
  if (ungraded.length > 0 || scorePercent === null) {
    return { state: "pending_grading", score: null, passed: false, pending: true, ungradedEssayCount: ungraded.length };
  }
  const passed = scorePercent >= Number(input.passPercent ?? 60);
  return { state: passed ? "passed" : "failed", score: scorePercent, passed, pending: false, ungradedEssayCount: 0 };
}

/**
 * Essay question ids per exam (id + exam_id only — never answer_key).
 * Students read these under exam_questions_student_safe_read (enrolled,
 * published exam). On any read failure the map is empty and derivation
 * falls back to status/score alone.
 */
export async function loadEssayQuestionIds(
  supabase: SupabaseClient,
  examIds: readonly string[]
): Promise<Map<string, string[]>> {
  const byExam = new Map<string, string[]>();
  if (examIds.length === 0) return byExam;
  const { data } = await supabase
    .from("exam_questions")
    .select("id,exam_id")
    .in("exam_id", [...examIds])
    .eq("question_type", "essay")
    .limit(1000);
  for (const row of (data ?? []) as { id: string; exam_id: string }[]) {
    const list = byExam.get(row.exam_id) ?? [];
    list.push(row.id);
    byExam.set(row.exam_id, list);
  }
  return byExam;
}

export type ChecklistGate = { complete: boolean; total: number; done: number; lessonSlug: string };

/**
 * M1: is the lesson checklist fully ticked by this student? Used as the
 * server-side guard before an exam attached to a lesson may start (exam
 * page + startExamAction; the start_exam RPC gets the same check in the
 * sitting SQL). Returns null when the lesson row cannot be read — callers
 * fail closed for a lesson-attached exam. An empty checklist is complete.
 */
export async function loadChecklistGate(
  supabase: SupabaseClient,
  lessonId: string,
  studentId: string
): Promise<ChecklistGate | null> {
  const { data: lesson } = await supabase
    .from("course_lessons")
    .select("slug,checklist")
    .eq("id", lessonId)
    .maybeSingle();
  if (!lesson) return null;
  const checklist = parseChecklist((lesson as { checklist: unknown }).checklist);
  if (checklist.length === 0) {
    return { complete: true, total: 0, done: 0, lessonSlug: (lesson as { slug: string }).slug };
  }
  const { data: doneRows } = await supabase
    .from("lesson_checklist_progress")
    .select("item_id")
    .eq("student_id", studentId)
    .eq("lesson_id", lessonId)
    .eq("done", true)
    .limit(500);
  const doneIds = new Set(((doneRows ?? []) as { item_id: string }[]).map((row) => row.item_id));
  return {
    complete: isChecklistComplete(checklist, doneIds),
    total: checklist.length,
    done: checklist.filter((item) => doneIds.has(item.id)).length,
    lessonSlug: (lesson as { slug: string }).slug
  };
}
