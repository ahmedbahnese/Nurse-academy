import { describe, expect, it } from "vitest";
import { coursePhaseNumber, sortCoursesByPhase } from "../lib/course-order";

describe("course phase order 1-2-3 (Batch 28)", () => {
  it("parses slug, English and Arabic titles", () => {
    expect(coursePhaseNumber({ slug: "nursing-phase-2" })).toBe(2);
    expect(coursePhaseNumber({ title_en: "Nurse Phase 3" })).toBe(3);
    expect(coursePhaseNumber({ title_ar: "المرحلة ١" })).toBe(1);
    expect(coursePhaseNumber({ slug: "first-aid", title_en: "First Aid" })).toBeNull();
  });
  it("orders 1 then 2 then 3, unphased last stable", () => {
    const input = [
      { slug: "nursing-phase-3" },
      { slug: "other-a" },
      { slug: "nursing-phase-1" },
      { slug: "nursing-phase-2" },
      { slug: "other-b" }
    ];
    expect(sortCoursesByPhase(input).map((c) => c.slug)).toEqual([
      "nursing-phase-1",
      "nursing-phase-2",
      "nursing-phase-3",
      "other-a",
      "other-b"
    ]);
  });
});
