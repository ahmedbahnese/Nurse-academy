/**
 * Canonicalise submitted exam answers before they reach the grading RPC.
 *
 * The RPC itself now compares multiple-choice answers as sets (migration
 * 20261201110000), but normalising here too keeps the stored attempt
 * answers canonical: multi-select answers are trimmed, de-duplicated
 * and sorted; single answers are trimmed; empty values are dropped.
 * Pure function, tested in tests/exam-answers.test.ts.
 */

export type SubmittedAnswers = Record<string, { answer?: string; answers?: string[] }>;

export function normalizeExamAnswers(answers: SubmittedAnswers): SubmittedAnswers {
  const out: SubmittedAnswers = {};
  for (const [questionId, value] of Object.entries(answers)) {
    if (Array.isArray(value.answers)) {
      const cleaned = [...new Set(value.answers.map((item) => item.trim()).filter(Boolean))].sort();
      out[questionId] = { answers: cleaned };
    } else if (typeof value.answer === "string") {
      out[questionId] = { answer: value.answer.trim() };
    }
  }
  return out;
}
