import { describe, expect, it } from "vitest";
import { normalizeExamAnswers } from "../lib/exam-answers";

describe("normalizeExamAnswers", () => {
  it("sorts multi-select answers so grading cannot depend on tick order", () => {
    expect(
      normalizeExamAnswers({ q1: { answers: ["غسل اليدين", "تعقيم الموضع", "غسل اليدين"] } })
    ).toEqual({ q1: { answers: ["تعقيم الموضع", "غسل اليدين"] } });
  });

  it("trims single answers and drops empty multi values", () => {
    expect(
      normalizeExamAnswers({
        q1: { answer: "  صح  " },
        q2: { answers: [" أ ", "", "ب"] },
      })
    ).toEqual({ q1: { answer: "صح" }, q2: { answers: ["أ", "ب"] } });
  });

  it("leaves already-canonical answers untouched", () => {
    expect(normalizeExamAnswers({ q1: { answers: ["a", "b"] }, q2: { answer: "x" } })).toEqual({
      q1: { answers: ["a", "b"] },
      q2: { answer: "x" },
    });
  });
});
