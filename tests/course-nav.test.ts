import { describe, expect, it } from "vitest";
import { buildCourseNav } from "../lib/course-nav";

const sections = [
  { id: "s1", position: 1, title_ar: "القسم الأول", title_en: "Section one" },
  { id: "s2", position: 0, title_ar: "القسم صفر", title_en: "Section zero" }
];

const lessons = [
  { id: "l1", section_id: "s1", slug: "lesson-one", position: 1, title_ar: "الدرس الأول", title_en: "Lesson one", duration_minutes: 5 },
  { id: "l2", section_id: "s1", slug: "lesson-two", position: 0, title_ar: "الدرس الثاني", title_en: "Lesson two", duration_minutes: null },
  { id: "l3", section_id: "s2", slug: "lesson-three", position: 0, title_ar: "الدرس الثالث", title_en: "Lesson three", duration_minutes: 10 }
];

describe("buildCourseNav", () => {
  it("orders sections and lessons by position", () => {
    const nav = buildCourseNav(sections, lessons, [], "lesson-one");
    expect(nav.sections.map((s) => s.id)).toEqual(["s2", "s1"]);
    expect(nav.sections[1].lessons.map((l) => l.slug)).toEqual(["lesson-two", "lesson-one"]);
    expect(nav.totalLessons).toBe(3);
  });

  it("marks the current lesson and completed lessons", () => {
    const nav = buildCourseNav(sections, lessons, new Set(["l3"]), "lesson-two");
    const flat = nav.sections.flatMap((s) => s.lessons);
    expect(flat.find((l) => l.slug === "lesson-two")?.state).toBe("current");
    expect(flat.find((l) => l.slug === "lesson-three")?.state).toBe("completed");
    expect(flat.find((l) => l.slug === "lesson-one")?.state).toBe("todo");
    expect(nav.completedTotal).toBe(1);
    expect(nav.sections[0].completedCount).toBe(1);
    expect(nav.sections[1].completedCount).toBe(0);
  });

  it("computes previous/next slugs around the current lesson", () => {
    const nav = buildCourseNav(sections, lessons, [], "lesson-one");
    // flat order: lesson-three (s2), lesson-two (s1), lesson-one (s1)
    expect(nav.previousSlug).toBe("lesson-two");
    expect(nav.nextSlug).toBeNull();
    expect(nav.currentIndex).toBe(2);

    const first = buildCourseNav(sections, lessons, [], "lesson-three");
    expect(first.previousSlug).toBeNull();
    expect(first.nextSlug).toBe("lesson-two");
  });

  it("returns -1 and no neighbours for an unknown current slug", () => {
    const nav = buildCourseNav(sections, lessons, [], "missing");
    expect(nav.currentIndex).toBe(-1);
    expect(nav.previousSlug).toBeNull();
    expect(nav.nextSlug).toBeNull();
  });

  it("marks checklist and exam rows per lesson (Moodle-style)", () => {
    const nav = buildCourseNav(sections, lessons, [], "lesson-one", {
      checklist: new Map([
        ["l1", { total: 4, done: 4 }],
        ["l2", { total: 3, done: 1 }]
      ]),
      exams: new Map([
        ["l1", { title_ar: "اختبار ١", title_en: "Test 1", passed: true }],
        ["l2", { title_ar: "اختبار ٢", title_en: "Test 2", passed: false }]
      ])
    });
    const flat = nav.sections.flatMap((s) => s.lessons);
    const one = flat.find((l) => l.slug === "lesson-one")!;
    expect(one.checklistState).toBe("completed");
    expect(one.checklistTotal).toBe(4);
    expect(one.checklistDone).toBe(4);
    expect(one.examState).toBe("passed");
    expect(one.examTitleEn).toBe("Test 1");
    const two = flat.find((l) => l.slug === "lesson-two")!;
    expect(two.checklistState).toBe("todo");
    expect(two.checklistDone).toBe(1);
    expect(two.examState).toBe("todo");
    const three = flat.find((l) => l.slug === "lesson-three")!;
    expect(three.checklistState).toBe("none");
    expect(three.examState).toBe("none");
  });

  it("counts partial checklist progress in the course percent (Batch 18)", () => {
    // 3 lessons: one completed (=1), one 9/27 ticked (=1/3), one untouched.
    const nav = buildCourseNav(sections, lessons, new Set(["l3"]), null, {
      checklist: new Map([
        ["l1", { total: 27, done: 9 }],
        ["l2", { total: 10, done: 0 }]
      ])
    });
    const flat = nav.sections.flatMap((s) => s.lessons);
    expect(flat.find((l) => l.id === "l3")?.progressFraction).toBe(1);
    expect(flat.find((l) => l.id === "l1")?.progressFraction).toBeCloseTo(1 / 3);
    expect(flat.find((l) => l.id === "l2")?.progressFraction).toBe(0);
    // (1 + 1/3 + 0) / 3 = 44.4% → 44
    expect(nav.progressPercent).toBe(44);
  });

  it("percent is 0 with no lessons and 100 when all completed", () => {
    expect(buildCourseNav([], [], [], null).progressPercent).toBe(0);
    const done = buildCourseNav(sections, lessons, new Set(["l1", "l2", "l3"]), "lesson-one");
    expect(done.progressPercent).toBe(100);
  });

  it("a lesson without a checklist contributes 0 until completed", () => {
    const nav = buildCourseNav(sections, lessons, [], null);
    expect(nav.progressPercent).toBe(0);
    expect(nav.sections.flatMap((s) => s.lessons).every((l) => l.progressFraction === 0)).toBe(true);
  });

  it("never carries checklist item texts (or other extra columns) into the nav payload — audit H2", () => {
    // The course page selects course_lessons.checklist server-side only to
    // count items; the nav is passed to client components, so a spread of
    // the lesson row leaked every item text to guests in the page HTML.
    const lessonsWithChecklist = lessons.map((lesson) => ({
      ...lesson,
      checklist: [{ id: "c1", text_ar: "نص سري", text_en: "SECRET CHECKLIST TEXT" }],
      content_ar: "SECRET LESSON CONTENT",
      video_url: "https://example.invalid/secret.mp4"
    }));
    const nav = buildCourseNav(sections, lessonsWithChecklist, [], null, {
      checklist: new Map([["l1", { total: 1, done: 0 }]])
    });
    const payload = JSON.stringify(nav);
    expect(payload).not.toContain("SECRET CHECKLIST TEXT");
    expect(payload).not.toContain("نص سري");
    expect(payload).not.toContain("SECRET LESSON CONTENT");
    expect(payload).not.toContain("secret.mp4");
    // Counts still work for guests/unenrolled.
    const one = nav.sections.flatMap((s) => s.lessons).find((l) => l.id === "l1")!;
    expect(one.checklistTotal).toBe(1);
    expect(one.checklistState).toBe("todo");
  });
});
