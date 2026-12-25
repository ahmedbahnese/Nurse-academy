import { describe, expect, it } from "vitest";
import { categoryTiles, coverClassFor, durationLabel, initialsOf, sortCourses, type CourseCardData } from "../lib/course-cards";

function card(partial: Partial<CourseCardData>): CourseCardData {
  return {
    id: "id", title_ar: "", title_en: "", slug: "s", description_ar: "", description_en: "",
    category_ar: "", category_en: "", level_ar: "", level_en: "", status: "published",
    created_at: "2026-01-01", updated_at: "2026-01-01",
    lessonsCount: null, examsCount: null, totalDurationMinutes: null,
    academyNameAr: null, academyNameEn: null, academySlug: null,
    ...partial
  };
}

describe("categoryTiles", () => {
  it("counts real categories and skips blank ones", () => {
    const tiles = categoryTiles([
      card({ category_en: "Nursing", category_ar: "التمريض" }),
      card({ category_en: "Nursing", category_ar: "التمريض" }),
      card({ category_en: "", category_ar: "" })
    ]);
    expect(tiles).toEqual([{ key: "Nursing", ar: "التمريض", en: "Nursing", count: 2 }]);
  });
});

describe("sortCourses", () => {
  const courses = [
    card({ slug: "a", lessonsCount: 11, examsCount: 11, created_at: "2026-01-03" }),
    card({ slug: "b", lessonsCount: 16, examsCount: 16, created_at: "2026-01-01" }),
    card({ slug: "c", lessonsCount: null, examsCount: null, created_at: "2026-01-02" })
  ];
  it("featured (default) orders phases 1, 2, 3 (Batch 28)", () => {
    const phased = [
      card({ slug: "nursing-phase-3" }),
      card({ slug: "nursing-phase-1" }),
      card({ slug: "nursing-phase-2" })
    ];
    expect(sortCourses(phased, "featured", "en").map((c) => c.slug)).toEqual([
      "nursing-phase-1",
      "nursing-phase-2",
      "nursing-phase-3"
    ]);
  });
  it("newest and lessons sorts work", () => {
    expect(sortCourses(courses, "newest", "en").map((c) => c.slug)).toEqual(["a", "c", "b"]);
    expect(sortCourses(courses, "lessons", "en").map((c) => c.slug)).toEqual(["b", "a", "c"]);
  });
});

describe("helpers", () => {
  it("cover class is stable per slug", () => {
    expect(coverClassFor("nursing-phase-1")).toBe(coverClassFor("nursing-phase-1"));
    expect(coverClassFor("nursing-phase-1")).toMatch(/^cover-/);
  });
  it("initials and duration labels are honest", () => {
    expect(initialsOf("Nurse Academy")).toBe("NA");
    expect(initialsOf("")).toBe("N");
    expect(durationLabel(null, "en")).toBeNull();
    expect(durationLabel(45, "en")).toBe("45 min");
    expect(durationLabel(90, "ar")).toBe("1.5 ساعة");
  });
});
