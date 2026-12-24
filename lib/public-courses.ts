import type { CourseCardData } from "@/lib/course-cards";
import type { ManagedCourse } from "@/lib/supabase/types";

/**
 * Batch 22: enrich published courses with REAL counts (published
 * lessons/exams, declared durations, publishing academy) for the
 * Siraj-style cards, homepage stats, and catalog. Every read is a
 * public/anon-readable published-only query; any failure degrades that
 * count to null (omitted in UI) — numbers are never invented.
 *
 * The client is typed loosely: the public (cookie-free) client and the
 * server client have different generics but the same query surface.
 */
type QueryResult<T> = Promise<{ data: T[] | null; error: unknown }>;
type LooseClient = {
  from: (table: string) => {
    select: (columns: string) => {
      in: (column: string, values: string[]) => {
        eq: (column: string, value: string) => { limit: (n: number) => QueryResult<Record<string, unknown>> };
        limit: (n: number) => QueryResult<Record<string, unknown>>;
      };
    };
  };
};

const NON_PUBLIC_ACADEMY_STATUSES = new Set(["draft", "archived", "suspended", "hidden", "disabled"]);

export async function enrichCourses(client: unknown, courses: ManagedCourse[]): Promise<CourseCardData[]> {
  const base: CourseCardData[] = courses.map((course) => ({
    ...course,
    lessonsCount: null,
    examsCount: null,
    totalDurationMinutes: null,
    academyNameAr: null,
    academyNameEn: null,
    academySlug: null
  }));
  if (!courses.length) return base;
  const supabase = client as LooseClient;
  const courseIds = courses.map((course) => course.id);

  try {
    const [{ data: sectionRows, error: sectionsError }, { data: examRows, error: examsError }, { data: linkRows }] =
      await Promise.all([
        supabase.from("course_sections").select("id,course_id").in("course_id", courseIds).limit(5000),
        supabase.from("exams").select("id,course_id").in("course_id", courseIds).eq("status", "published").limit(5000),
        supabase.from("course_academies").select("course_id,academy_id").in("course_id", courseIds).limit(500)
      ]);

    const courseBySection = new Map<string, string>();
    if (!sectionsError) {
      for (const row of sectionRows ?? []) courseBySection.set(String(row.id), String(row.course_id));
      const sectionIds = [...courseBySection.keys()];
      if (sectionIds.length) {
        const { data: lessonRows, error: lessonsError } = await supabase
          .from("course_lessons")
          .select("id,section_id,duration_minutes")
          .in("section_id", sectionIds)
          .eq("status", "published")
          .limit(10000);
        if (!lessonsError) {
          for (const card of base) {
            card.lessonsCount = 0;
          }
          const byId = new Map(base.map((card) => [card.id, card]));
          for (const row of lessonRows ?? []) {
            const card = byId.get(courseBySection.get(String(row.section_id)) ?? "");
            if (!card) continue;
            card.lessonsCount = (card.lessonsCount ?? 0) + 1;
            const minutes = typeof row.duration_minutes === "number" ? row.duration_minutes : null;
            if (minutes && minutes > 0) card.totalDurationMinutes = (card.totalDurationMinutes ?? 0) + minutes;
          }
        }
      } else {
        for (const card of base) card.lessonsCount = 0;
      }
    }

    if (!examsError) {
      const byId = new Map(base.map((card) => [card.id, card]));
      for (const card of base) card.examsCount = 0;
      for (const row of examRows ?? []) {
        const card = byId.get(String(row.course_id));
        if (card) card.examsCount = (card.examsCount ?? 0) + 1;
      }
    }

    const academyIds = [...new Set((linkRows ?? []).map((row) => String(row.academy_id)))];
    if (academyIds.length) {
      const { data: academyRows } = await supabase
        .from("academies")
        .select("id,slug,name_ar,name_en,status")
        .in("id", academyIds)
        .limit(100);
      const publicById = new Map<string, Record<string, unknown>>();
      for (const row of academyRows ?? []) {
        const status = typeof row.status === "string" ? row.status.toLowerCase() : "";
        if (row.slug && (!status || !NON_PUBLIC_ACADEMY_STATUSES.has(status))) publicById.set(String(row.id), row);
      }
      const byId = new Map(base.map((card) => [card.id, card]));
      for (const link of linkRows ?? []) {
        const card = byId.get(String(link.course_id));
        const academy = publicById.get(String(link.academy_id));
        if (card && academy && !card.academySlug) {
          card.academySlug = String(academy.slug);
          card.academyNameAr = String(academy.name_ar ?? "") || null;
          card.academyNameEn = String(academy.name_en ?? "") || null;
        }
      }
    }
  } catch {
    // Counts stay null and are omitted — never substituted.
  }
  return base;
}
