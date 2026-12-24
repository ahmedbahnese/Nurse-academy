import type { ManagedCourse } from "@/lib/supabase/types";

/**
 * Batch 22 (Siraj-style cards/catalog): a published course plus REAL
 * counts read from the database. Counts are null when the read failed —
 * the UI omits them instead of inventing numbers. No ratings, student
 * counts, prices, or testimonials exist in the schema, so none are
 * modelled here.
 */
export type CourseCardData = ManagedCourse & {
  lessonsCount: number | null;
  examsCount: number | null;
  /** Sum of published lesson durations; null when no lesson declares one. */
  totalDurationMinutes: number | null;
  academyNameAr: string | null;
  academyNameEn: string | null;
  academySlug: string | null;
};

export type CategoryTile = {
  key: string;
  ar: string;
  en: string;
  count: number;
};

/** Real categories from the published courses, with real course counts. */
export function categoryTiles(courses: readonly ManagedCourse[]): CategoryTile[] {
  const tiles = new Map<string, CategoryTile>();
  for (const course of courses) {
    const ar = (course.category_ar ?? "").trim();
    const en = (course.category_en ?? "").trim();
    const key = en || ar;
    if (!key) continue;
    const tile = tiles.get(key) ?? { key, ar: ar || en, en: en || ar, count: 0 };
    tile.count += 1;
    tiles.set(key, tile);
  }
  return [...tiles.values()].sort((a, b) => b.count - a.count || a.en.localeCompare(b.en));
}

export type CatalogSort = "featured" | "newest" | "oldest" | "title" | "lessons";

/**
 * Featured = most real content first (lessons, then exams), newest as
 * tiebreak. Unknown counts sort last, never as invented zeros-as-facts
 * in the UI (sorting only).
 */
export function sortCourses<T extends CourseCardData>(courses: readonly T[], sort: CatalogSort, locale: "ar" | "en"): T[] {
  const list = [...courses];
  const titleOf = (course: T) => (locale === "ar" ? course.title_ar || course.title_en : course.title_en || course.title_ar);
  switch (sort) {
    case "title":
      list.sort((a, b) => titleOf(a).localeCompare(titleOf(b), locale));
      break;
    case "oldest":
      list.sort((a, b) => (a.created_at || "").localeCompare(b.created_at || ""));
      break;
    case "lessons":
      list.sort((a, b) => (b.lessonsCount ?? -1) - (a.lessonsCount ?? -1) || (b.created_at || "").localeCompare(a.created_at || ""));
      break;
    case "featured":
      list.sort(
        (a, b) =>
          (b.lessonsCount ?? -1) - (a.lessonsCount ?? -1) ||
          (b.examsCount ?? -1) - (a.examsCount ?? -1) ||
          (b.created_at || "").localeCompare(a.created_at || "")
      );
      break;
    default:
      list.sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""));
  }
  return list;
}

const COVER_CLASSES = ["cover-lavender", "cover-mint", "cover-sky", "cover-pink", "cover-sand", "cover-teal"] as const;

/** Stable pastel cover per course (hash of slug) — decoration only. */
export function coverClassFor(slug: string): string {
  let hash = 0;
  for (let i = 0; i < slug.length; i += 1) hash = (hash * 31 + slug.charCodeAt(i)) >>> 0;
  return COVER_CLASSES[hash % COVER_CLASSES.length];
}

/** Initials avatar text from a real name (max 2 letters). */
export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "N";
  return parts.slice(0, 2).map((part) => part.charAt(0).toUpperCase()).join("");
}

/** Honest duration label from real minutes; null when unknown. */
export function durationLabel(minutes: number | null, locale: "ar" | "en"): string | null {
  if (!minutes || minutes <= 0) return null;
  if (minutes < 60) return locale === "ar" ? `${minutes} دقيقة` : `${minutes} min`;
  const hours = Math.round((minutes / 60) * 10) / 10;
  const text = Number.isInteger(hours) ? String(hours) : hours.toFixed(1);
  return locale === "ar" ? `${text} ساعة` : `${text} hrs`;
}
