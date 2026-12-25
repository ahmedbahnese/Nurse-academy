// Batch 28 (Ahmed): courses appear in phase order 1, then 2, then 3,
// everywhere they list. Deterministic: explicit phase number parsed
// from slug/title (Latin or Arabic-Indic digits); courses without a
// phase number keep their relative order after phased ones.

type OrderableCourse = {
  slug?: string | null;
  title_en?: string | null;
  title_ar?: string | null;
};

const ARABIC_DIGITS: Record<string, string> = { "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4", "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9" };

export function coursePhaseNumber(course: OrderableCourse): number | null {
  const text = `${course.slug ?? ""} ${course.title_en ?? ""} ${course.title_ar ?? ""}`
    .replace(/[٠-٩]/g, (digit) => ARABIC_DIGITS[digit] ?? digit)
    .toLowerCase();
  const match =
    text.match(/phase[\s-]*(\d+)/) ??
    text.match(/المرحلة\s*(\d+)/) ??
    text.match(/مرحلة\s*(\d+)/);
  if (!match) return null;
  const value = Number.parseInt(match[1], 10);
  return Number.isFinite(value) ? value : null;
}

export function sortCoursesByPhase<T extends OrderableCourse>(courses: readonly T[]): T[] {
  return courses
    .map((course, index) => ({ course, index, phase: coursePhaseNumber(course) }))
    .sort((a, b) => {
      if (a.phase !== null && b.phase !== null) return a.phase - b.phase || a.index - b.index;
      if (a.phase !== null) return -1;
      if (b.phase !== null) return 1;
      return a.index - b.index;
    })
    .map((entry) => entry.course);
}
