import { describe, expect, it } from "vitest";
import { parsePastedQuestions } from "../lib/exam-paste";

describe("parsePastedQuestions", () => {
  it("parses an mcq block with the * marker", () => {
    const { questions, errors } = parsePastedQuestions(
      "ما هو أول إجراء قبل سحب الدم؟\n* غسل اليدين\nارتداء القفازين\nتحضير الأدوات"
    );
    expect(errors).toEqual([]);
    expect(questions).toHaveLength(1);
    expect(questions[0]).toMatchObject({
      prompt_ar: "ما هو أول إجراء قبل سحب الدم؟",
      question_type: "mcq",
      options: ["غسل اليدين", "ارتداء القفازين", "تحضير الأدوات"],
      answer: "غسل اليدين",
      points: 1,
    });
  });

  it("detects a true/false question from صح/خطأ options", () => {
    const { questions, errors } = parsePastedQuestions("هل يجب تعقيم موضع الحقن؟\n* صح\nخطأ");
    expect(errors).toEqual([]);
    expect(questions[0].question_type).toBe("true_false");
    expect(questions[0].answer).toBe("صح");
  });

  it("detects multiple_choice when two options are marked", () => {
    const { questions, errors } = parsePastedQuestions(
      "اختر كل ما ينطبق على الحقن العضلي\n* موقع مناسب\n* تعقيم الموضع\nالحقن في الوريد"
    );
    expect(errors).toEqual([]);
    expect(questions[0].question_type).toBe("multiple_choice");
    expect(questions[0].answers).toEqual(["تعقيم الموضع", "موقع مناسب"]);
  });

  it("makes a prompt-only block an essay question", () => {
    const { questions, errors } = parsePastedQuestions("اشرح خطوات التعامل مع صدمة الحساسية");
    expect(errors).toEqual([]);
    expect(questions[0].question_type).toBe("essay");
    expect(questions[0].options).toEqual([]);
  });

  it("splits several blocks on blank lines and reports a block with no marked answer", () => {
    const { questions, errors } = parsePastedQuestions(
      "سؤال أول؟\n* أ\nب\n\nسؤال بلا إجابة؟\nأ\nب\n\nسؤال ثالث؟\n* أ\nب"
    );
    expect(questions).toHaveLength(2);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("السؤال 2");
  });

  it("reports duplicate options instead of inventing a question", () => {
    const { errors } = parsePastedQuestions("سؤال؟\n* أ\nأ");
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("مكررة");
  });

  it("returns no questions for empty input", () => {
    expect(parsePastedQuestions("   \n\n  ")).toEqual({ questions: [], errors: [] });
  });
});
