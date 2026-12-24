// Public course structure loader — Batch 25 (speed).
//
// Before: the course page ran ~14 Supabase queries in ~10 sequential
// waves on EVERY request (course → sections → lessons/exams → academy
// link → academy → assignments → related → enrich related), and the
// lesson page re-fetched the same structure plus every lesson's full
// content/checklist. Live course TTFB measured 2.1–6.6s.
//
// The public structure of a published course (course row, sections,
// lesson nav fields, exams, academy attribution, published
// assignments, related-course cards) is identical for every visitor,
// so it is loaded once through the cookie-free public client and
// cached with unstable_cache (60s, same freshness as home/catalog
// ISR). Per-user state (enrollment, progress, checklist ticks, exam
// attempts, submissions) is NEVER cached here — pages fetch it fresh
// with the user's session client and merge it over this structure.
//
// Checklist privacy (audit H2): lesson rows are transformed to a
// checklist TOTAL here; item texts never leave this module, cached
// or otherwise.

import { cache } from "react";
import { unstable_cache } from "next/cache";
import { parseChecklist } from "./checklist";
import { enrichCourses } from "./public-courses";
import { createPublicClient } from "./supabase/public";
import type { CourseCardData } from "./course-cards";
import type { ManagedCourse } from "./supabase/types";

export type PublicCourseLesson = {
  id: string;
  section_id: string;
  slug: string;
  title_ar: string;
  title_en: string;
  position: number;
  duration_minutes: number | null;
  checklistTotal: number;
};

export type PublicCourseExam = {
  id: string;
  lesson_id: string | null;
  title_ar: string;
  title_en: string;
  duration_minutes: number | null;
  pass_percent: number;
  max_attempts: number;
};

export type PublicCourseStructure = {
  course: ManagedCourse;
  sections: { id: string; title_ar: string; title_en: string; position: number }[];
  lessons: PublicCourseLesson[];
  exams: PublicCourseExam[];
  academy: { slug: string; name_ar: string; name_en: string } | null;
  assignments: {
    id: string;
    title_ar: string;
    title_en: string;
    due_at: string | null;
    allow_resubmission: boolean;
  }[];
  relatedCourses: CourseCardData[];
};

const COURSE_COLUMNS =
  "id,title_ar,title_en,slug,description_ar,description_en,category_ar,category_en,level_ar,level_en,status,created_at,updated_at";
const NON_PUBLIC_ACADEMY_STATUSES = new Set(["draft", "archived", "suspended", "hidden", "disabled"]);

async function loadPublicCourseStructure(slug: string): Promise<PublicCourseStructure | null> {
  const supabase = createPublicClient();
  const { data: courseRow } = await supabase
    .from("courses")
    .select(COURSE_COLUMNS)
    .eq("slug", slug)
    .eq("status", "published")
    .maybeSingle();
  if (!courseRow) return null;
  const course = courseRow as unknown as ManagedCourse;

  // Wave 1: everything keyed by course id, in parallel.
  const [{ data: sectionRows }, { data: examRows }, { data: assignmentRows }, { data: linkRows }, { data: relatedRows }] =
    await Promise.all([
      supabase
        .from("course_sections")
        .select("id,title_ar,title_en,position")
        .eq("course_id", course.id)
        .order("position", { ascending: true })
        .limit(500),
      supabase
        .from("exams")
        .select("id,lesson_id,title_ar,title_en,duration_minutes,pass_percent,max_attempts")
        .eq("course_id", course.id)
        .eq("status", "published")
        .order("created_at", { ascending: false })
        .limit(50),
      supabase
        .from("assignments")
        .select("id,title_ar,title_en,due_at,allow_resubmission")
        .eq("course_id", course.id)
        .eq("status", "published")
        .order("created_at", { ascending: false })
        .limit(50),
      supabase.from("course_academies").select("academy_id").eq("course_id", course.id).limit(10),
      supabase
        .from("courses")
        .select(COURSE_COLUMNS)
        .eq("status", "published")
        .neq("id", course.id)
        .order("created_at", { ascending: false })
        .limit(3)
    ]);

  const sections = (sectionRows ?? []) as PublicCourseStructure["sections"];
  const sectionIds = sections.map((section) => section.id);
  const academyIds = [...new Set(((linkRows ?? []) as { academy_id: string }[]).map((row) => String(row.academy_id)))];

  // Wave 2: lessons (need section ids), academies (need link ids) and
  // related-course enrichment, in parallel.
  const [{ data: lessonRows }, { data: academyRows }, relatedCourses] = await Promise.all([
    sectionIds.length
      ? supabase
          .from("course_lessons")
          .select("id,section_id,slug,title_ar,title_en,position,duration_minutes,checklist")
          .in("section_id", sectionIds)
          .eq("status", "published")
          .order("position", { ascending: true })
          .limit(500)
      : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    academyIds.length
      ? supabase.from("academies").select("id,slug,name_ar,name_en,status").in("id", academyIds).limit(10)
      : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    enrichCourses(supabase, (relatedRows ?? []) as unknown as ManagedCourse[])
  ]);

  const lessons: PublicCourseLesson[] = ((lessonRows ?? []) as Record<string, unknown>[]).map((row) => ({
    id: String(row.id),
    section_id: String(row.section_id),
    slug: String(row.slug),
    title_ar: String(row.title_ar ?? ""),
    title_en: String(row.title_en ?? ""),
    position: Number(row.position ?? 0),
    duration_minutes: typeof row.duration_minutes === "number" ? row.duration_minutes : null,
    // Count only — item texts are dropped here and never cached/sent.
    checklistTotal: parseChecklist(row.checklist).length
  }));

  let academy: PublicCourseStructure["academy"] = null;
  const publicAcademy = ((academyRows ?? []) as Record<string, unknown>[]).find((row) => {
    const status = typeof row.status === "string" ? row.status.toLowerCase() : "";
    return row.slug && (!status || !NON_PUBLIC_ACADEMY_STATUSES.has(status));
  });
  if (publicAcademy) {
    academy = {
      slug: String(publicAcademy.slug),
      name_ar: String(publicAcademy.name_ar ?? ""),
      name_en: String(publicAcademy.name_en ?? "")
    };
  }

  return {
    course,
    sections,
    lessons,
    exams: (examRows ?? []) as unknown as PublicCourseExam[],
    academy,
    assignments: (assignmentRows ?? []) as unknown as PublicCourseStructure["assignments"],
    relatedCourses
  };
}

/**
 * Cached public structure for a published course slug (60s). A null
 * result (unknown/unpublished slug) is cached too, so repeated 404s
 * stay cheap; a just-published course appears within a minute, the
 * same freshness window as the catalog ISR.
 */
// Batch 26: React cache() on top of unstable_cache — generateMetadata
// and the page both ask for the structure in the same request, and
// this guarantees one shared promise instead of relying on the data
// cache to dedupe concurrent misses.
export const getPublicCourseStructure = cache(
  (slug: string): Promise<PublicCourseStructure | null> =>
    unstable_cache(() => loadPublicCourseStructure(slug), ["public-course-structure", slug], {
      revalidate: 60,
      tags: [`course-structure:${slug}`]
    })()
);
