import { describe, expect, it } from "vitest";
import { isChecklistHeaderItem, parseChecklist } from "../lib/checklist";

describe("checklist header guard (Batch 28)", () => {
  const headers = [
    "ANDALUSIAHOSPITALS",
    "Andalusia Group",
    "Nursing Department",
    "Competency Checklist",
    "Nurse's name:",
    "Job Title:",
    "Unit:",
    "Methodof EvaluationKeys:",
    "Method of Evaluation Keys:",
    "0."
  ];
  it.each(headers)("drops header %s", (text) => {
    expect(isChecklistHeaderItem({ text_ar: "", text_en: text })).toBe(true);
  });
  it("keeps real clinical steps", () => {
    for (const text of [
      "Wash hands before the procedure",
      "Check the unit of insulin prescribed",
      "Assess the patient's name band",
      "1. Prepare the equipment"
    ]) {
      expect(isChecklistHeaderItem({ text_ar: "", text_en: text })).toBe(false);
    }
  });
  it("parseChecklist filters headers, keeps steps", () => {
    const items = parseChecklist([
      { id: "c1", text_ar: "", text_en: "Andalusia Group" },
      { id: "c2", text_ar: "", text_en: "Wash hands" },
      { id: "c3", text_ar: "", text_en: "Unit:" }
    ]);
    expect(items.map((i) => i.id)).toEqual(["c2"]);
  });
});
