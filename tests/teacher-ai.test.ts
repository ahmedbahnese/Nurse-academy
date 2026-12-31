import { describe, expect, it } from "vitest";
import { parsePastedQuestions } from "../lib/exam-paste";
import {
  actionNeedsConfirmation,
  draftPreviewPath,
  isTeacherAiAction,
  lessonPreviewPath,
  publishBlockers,
  teacherAiInstruction,
  toExamQuestionRows,
} from "../lib/teacher-ai";

describe("teacher AI builder rules", () => {
  it("writes need confirmation, chat/list do not", () => {
    expect(actionNeedsConfirmation("create_course")).toBe(true);
    expect(actionNeedsConfirmation("add_lesson")).toBe(true);
    expect(actionNeedsConfirmation("add_exam")).toBe(true);
    expect(actionNeedsConfirmation("publish")).toBe(true);
    expect(actionNeedsConfirmation("chat")).toBe(false);
    expect(actionNeedsConfirmation("list_courses")).toBe(false);
    expect(isTeacherAiAction("delete_course")).toBe(false);
  });

  it("preview links stay inside the instructor area", () => {
    expect(draftPreviewPath("abc")).toBe("/dashboard/instructor/courses/abc");
    expect(lessonPreviewPath("abc", "def")).toBe("/dashboard/instructor/courses/abc/lessons/def");
  });

  it("publish gate explains blockers", () => {
    expect(publishBlockers([])).toHaveLength(1);
    expect(
      publishBlockers([{ title_ar: "درس", title_en: "", content_ar: "x", content_en: "", status: "draft" }])
    ).toHaveLength(2);
    expect(
      publishBlockers([{ title_ar: "درس", title_en: "Lesson", content_ar: "x", content_en: "y", status: "draft" }])
    ).toEqual([]);
  });

  it("paste questions keep teacher-marked answers, never invented", () => {
    const parsed = parsePastedQuestions("سؤال؟\n* صح\nخطأ\n\nسؤال بلا علامة؟\nأ\nب");
    expect(parsed.questions).toHaveLength(1);
    expect(parsed.errors).toHaveLength(1);
    const rows = toExamQuestionRows("exam-1", parsed.questions);
    expect(rows[0].answer_key).toEqual({ answer: "صح" });
    expect(rows[0].position).toBe(0);
  });

  it("AI instruction is suggest-only with paste format", () => {
    const text = teacherAiInstruction("اقترح أسئلة");
    expect(text).toContain("Never claim you created");
    expect(text).toContain("'* '");
  });
});
