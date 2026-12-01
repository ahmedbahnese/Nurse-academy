import { describe, expect, it } from "vitest";
import { parseTopicList, resolveUniqueSlug, slugifyTitle } from "../lib/quick-course";

describe("parseTopicList", () => {
  it("parses one topic per line, keeping order", () => {
    const { topics, errors } = parseTopicList("الحقن العضلي\nسحب الدم\nرسم القلب");
    expect(errors).toEqual([]);
    expect(topics.map((item) => item.title_ar)).toEqual(["الحقن العضلي", "سحب الدم", "رسم القلب"]);
    expect(topics.every((item) => item.duration_minutes === null)).toBe(true);
  });

  it("reads an optional | minutes suffix, with or without the word دقيقة", () => {
    const { topics } = parseTopicList("الحقن العضلي | 10\nسحب الدم | 5 دقيقة\nرسم القلب");
    expect(topics).toEqual([
      { title_ar: "الحقن العضلي", duration_minutes: 10 },
      { title_ar: "سحب الدم", duration_minutes: 5 },
      { title_ar: "رسم القلب", duration_minutes: null },
    ]);
  });

  it("keeps a pipe in the title when the right side is not a number", () => {
    const { topics } = parseTopicList("القسطرة | العناية بها");
    expect(topics).toEqual([{ title_ar: "القسطرة | العناية بها", duration_minutes: null }]);
  });

  it("skips blank lines and reports an over-long title", () => {
    const long = "أ".repeat(161);
    const { topics, errors } = parseTopicList(`\nالحقن العضلي\n\n${long}\nسحب الدم`);
    expect(topics.map((item) => item.title_ar)).toEqual(["الحقن العضلي", "سحب الدم"]);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("السطر 4");
  });
});

describe("slugifyTitle + resolveUniqueSlug", () => {
  it("slugifies an English title and falls back cleanly", () => {
    expect(slugifyTitle("Nurse Phase 4: Basic Skills!")).toBe("nurse-phase-4-basic-skills");
    expect(slugifyTitle("التمريض")).toBe("");
  });

  it("appends -2, -3 until the slug is unused", () => {
    expect(resolveUniqueSlug("nurse-phase-4", new Set(["nurse-phase-4", "nurse-phase-4-2"]))).toBe("nurse-phase-4-3");
    expect(resolveUniqueSlug("nurse-phase-4", new Set())).toBe("nurse-phase-4");
  });
});
