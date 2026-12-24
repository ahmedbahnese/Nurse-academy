import { describe, expect, it } from "vitest";
import { deriveExamResult, ungradedEssayIds } from "../lib/exam-result";

// Audit H6 (2026-12-24): the submit RPC auto-grades essays as 0, so an
// attempt with ungraded essays must derive as pending — never pass/fail.
describe("deriveExamResult", () => {
  it("MCQ-only attempt keeps the stored pass/fail (unchanged flow)", () => {
    expect(deriveExamResult({ status: "graded", scorePercent: 80, passPercent: 60, essayQuestionIds: [], answers: {} }))
      .toMatchObject({ state: "passed", score: 80, passed: true, pending: false });
    expect(deriveExamResult({ status: "graded", scorePercent: 40, passPercent: 60, essayQuestionIds: [], answers: {} }))
      .toMatchObject({ state: "failed", score: 40, passed: false, pending: false });
  });

  it("essay attempt auto-graded 0 at submit is pending, not failed", () => {
    const result = deriveExamResult({
      status: "graded",
      scorePercent: 0,
      passPercent: 60,
      essayQuestionIds: ["q-essay"],
      answers: { "q-essay": { answer: "نص المقال" } as never }
    });
    expect(result).toMatchObject({ state: "pending_grading", score: null, passed: false, pending: true, ungradedEssayCount: 1 });
  });

  it("essay attempt whose auto score already passes is still pending (no early pass/certificate)", () => {
    const result = deriveExamResult({
      status: "graded",
      scorePercent: 90,
      passPercent: 60,
      essayQuestionIds: ["q-essay"],
      answers: { "q-essay": { answer: "نص" } as never }
    });
    expect(result.pending).toBe(true);
    expect(result.passed).toBe(false);
    expect(result.score).toBeNull();
  });

  it("one of two essays graded is still pending", () => {
    const result = deriveExamResult({
      status: "graded",
      scorePercent: 55,
      passPercent: 60,
      essayQuestionIds: ["q1", "q2"],
      answers: { q1: { manual_score: 4 }, q2: { answer: "نص" } as never }
    });
    expect(result).toMatchObject({ state: "pending_grading", ungradedEssayCount: 1 });
  });

  it("all essays graded → final result from the recomputed score", () => {
    const result = deriveExamResult({
      status: "graded",
      scorePercent: 75,
      passPercent: 60,
      essayQuestionIds: ["q1"],
      answers: { q1: { manual_score: 0 } }
    });
    expect(result).toMatchObject({ state: "passed", score: 75, pending: false });
  });

  it("post-fix RPC shape (submitted, score null) is pending even without essay ids", () => {
    expect(deriveExamResult({ status: "submitted", scorePercent: null, passPercent: 60 }))
      .toMatchObject({ state: "pending_grading", pending: true, score: null });
  });

  it("in-progress and expired attempts are neither pending nor passed", () => {
    expect(deriveExamResult({ status: "in_progress", scorePercent: null, passPercent: 60, essayQuestionIds: ["q1"], answers: {} }))
      .toMatchObject({ state: "in_progress", pending: false, passed: false });
    expect(deriveExamResult({ status: "expired", scorePercent: 0, passPercent: 60, essayQuestionIds: ["q1"], answers: {} }))
      .toMatchObject({ state: "expired", pending: false, passed: false });
  });

  it("ungradedEssayIds treats missing answers as ungraded and numeric manual_score (incl. 0) as graded", () => {
    expect(ungradedEssayIds(["a", "b", "c"], { a: { manual_score: 0 }, b: {} })).toEqual(["b", "c"]);
    expect(ungradedEssayIds(["a"], null)).toEqual(["a"]);
    expect(ungradedEssayIds([], {})).toEqual([]);
  });
});
