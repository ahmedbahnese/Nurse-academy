import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { loadCourseNav } from "../lib/course-progress";

const sections = [
  { id: "s1", title_ar: "القسم الأول", title_en: "Section One", position: 0 },
  { id: "s2", title_ar: "القسم الثاني", title_en: "Section Two", position: 1 }
];
const lessons = [
  {
    id: "l1",
    section_id: "s1",
    slug: "lesson-one",
    title_ar: "الدرس الأول",
    title_en: "Lesson One",
    position: 0,
    duration_minutes: 5,
    checklist: [
      { id: "c1", text_ar: "", text_en: "Check pulse" },
      { id: "c2", text_ar: "", text_en: "Check breathing" }
    ]
  },
  {
    id: "l2",
    section_id: "s1",
    slug: "lesson-two",
    title_ar: "الدرس الثاني",
    title_en: "Lesson Two",
    position: 1,
    duration_minutes: 3,
    checklist: [{ id: "c1", text_ar: "", text_en: "Wash hands" }]
  },
  { id: "l3", section_id: "s2", slug: "lesson-three", title_ar: "الدرس الثالث", title_en: "Lesson Three", position: 0, duration_minutes: null, checklist: [] }
];
const exams = [
  { id: "e1", lesson_id: "l1", title_ar: "اختبار ١", title_en: "Test 1", pass_percent: 60 },
  { id: "e2", lesson_id: "l2", title_ar: "اختبار ٢", title_en: "Test 2", pass_percent: 60 }
];

type Chain = {
  select: () => Chain;
  eq: () => Chain;
  in: () => Chain;
  limit: () => Promise<{ data: unknown[] }>;
};

function stubClient(tables: Record<string, unknown[]>) {
  return {
    from: (table: string): Chain => {
      const chain: Chain = {
        select: () => chain,
        eq: () => chain,
        in: () => chain,
        limit: async () => ({ data: tables[table] ?? [] })
      };
      return chain;
    }
  } as unknown as SupabaseClient;
}

describe("loadCourseNav", () => {
  it("shows every row to a visitor (no student): totals visible, nothing passed", async () => {
    const nav = await loadCourseNav(stubClient({}), sections, lessons, exams, null, null);
    expect(nav.totalLessons).toBe(3);
    expect(nav.completedTotal).toBe(0);
    const flat = nav.sections.flatMap((s) => s.lessons);
    const one = flat.find((l) => l.slug === "lesson-one")!;
    expect(one.checklistTotal).toBe(2);
    expect(one.checklistDone).toBe(0);
    expect(one.checklistState).toBe("todo");
    expect(one.examState).toBe("todo");
    const three = flat.find((l) => l.slug === "lesson-three")!;
    expect(three.checklistState).toBe("none");
    expect(three.examState).toBe("none");
  });

  it("marks completed lessons, finished checklists and passed exams for a student", async () => {
    const nav = await loadCourseNav(
      stubClient({
        learning_progress: [{ lesson_id: "l1", progress_percent: 100, completed_at: "2026-12-01T00:00:00Z" }],
        lesson_checklist_progress: [
          { lesson_id: "l1", item_id: "c1" },
          { lesson_id: "l1", item_id: "c2" },
          { lesson_id: "l2", item_id: "c1" }
        ],
        exam_attempts: [
          { exam_id: "e1", score_percent: 80, status: "submitted" },
          { exam_id: "e2", score_percent: 40, status: "submitted" }
        ]
      }),
      sections,
      lessons,
      exams,
      "student-1",
      "lesson-two"
    );
    expect(nav.completedTotal).toBe(1);
    expect(nav.currentIndex).toBe(1);
    const flat = nav.sections.flatMap((s) => s.lessons);
    const one = flat.find((l) => l.slug === "lesson-one")!;
    expect(one.state).toBe("completed");
    expect(one.checklistState).toBe("completed");
    expect(one.examState).toBe("passed");
    const two = flat.find((l) => l.slug === "lesson-two")!;
    expect(two.state).toBe("current");
    expect(two.checklistState).toBe("completed");
    expect(two.checklistDone).toBe(1);
    expect(two.examState).toBe("todo");
  });

  it("does not mark an exam passed while its essays await manual grading (audit H6)", async () => {
    const nav = await loadCourseNav(
      stubClient({
        exam_attempts: [
          // Auto score already above the pass mark, essay still ungraded.
          { exam_id: "e1", score_percent: 90, status: "graded", answers: { q1: { answer: "نص المقال" } } },
          // Essay graded → final score counts.
          { exam_id: "e2", score_percent: 90, status: "graded", answers: { q2: { answer: "نص", manual_score: 5 } } }
        ],
        exam_questions: [
          { id: "q1", exam_id: "e1" },
          { id: "q2", exam_id: "e2" }
        ]
      }),
      sections,
      lessons,
      exams,
      "student-1",
      null
    );
    const flat = nav.sections.flatMap((s) => s.lessons);
    expect(flat.find((l) => l.slug === "lesson-one")!.examState).toBe("todo");
    expect(flat.find((l) => l.slug === "lesson-two")!.examState).toBe("passed");
    // Checklist totals still derive from the server-side checklist rows,
    // and no item text reaches the nav payload (audit H2).
    expect(JSON.stringify(nav)).not.toContain("Check pulse");
    expect(flat.find((l) => l.slug === "lesson-one")!.checklistTotal).toBe(2);
  });
});
