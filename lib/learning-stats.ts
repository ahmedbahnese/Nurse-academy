// Learning statistics computed from REAL records only.
//
// - Weekly activity: lessons actually completed per day (from
//   learning_progress.completed_at), last 7 days ending today.
// - Day streak: consecutive days with any learning activity
//   (completed_at or last_viewed_at), ending today or yesterday.
// - Overall progress: completed / total lessons across enrolled courses.
// - NO hours: the platform does not track learning time, so no hours are
//   ever shown or invented. NO badges: achievements are real certificates
//   and passed exams (queried separately in the loader).
//
// All dates are UTC calendar days (ISO YYYY-MM-DD) so the computation is
// deterministic on the server and in tests. `today` is injectable for
// tests; callers pass `new Date()` (or omit it) in production.

export type ActivityDay = { key: string; date: Date; count: number };

export function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date.getTime());
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

/** Last 7 UTC days ending today (oldest first), with completed counts. */
export function weeklyActivity(completedAt: string[], today = new Date()): { days: ActivityDay[]; thisWeek: number; lastWeek: number } {
  const counts = new Map<string, number>();
  for (const value of completedAt) {
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) continue;
    const key = dayKey(parsed);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const start = addDays(today, -6);
  const days: ActivityDay[] = [];
  let thisWeek = 0;
  for (let i = 0; i < 7; i++) {
    const date = addDays(start, i);
    const count = counts.get(dayKey(date)) ?? 0;
    days.push({ key: dayKey(date), date, count });
    thisWeek += count;
  }
  let lastWeek = 0;
  for (let i = 7; i < 14; i++) {
    const date = addDays(start, -i + 6);
    lastWeek += counts.get(dayKey(date)) ?? 0;
  }
  return { days, thisWeek, lastWeek };
}

/**
 * Consecutive days with activity, ending today — or yesterday when
 * there is no activity today yet. 0 when there is no recent activity.
 */
export function dayStreak(activityDates: string[], today = new Date()): number {
  const active = new Set<string>();
  for (const value of activityDates) {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) active.add(dayKey(parsed));
  }
  let cursor = today;
  if (!active.has(dayKey(cursor))) cursor = addDays(cursor, -1);
  if (!active.has(dayKey(cursor))) return 0;
  let streak = 0;
  while (active.has(dayKey(cursor))) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

export type OverallProgress = {
  percent: number;
  completed: number;
  total: number;
  inProgress: number;
  upcoming: number;
};

/**
 * Overall progress across enrolled courses from lesson states.
 * Batch 18: each lesson may carry a real progress fraction (completed
 * = 1, otherwise its ticked checklist share); the percent averages the
 * fractions so partial checklist work counts. Without a fraction a
 * lesson counts 1 when completed, else 0 (previous behaviour).
 */
export function overallProgress(lessons: { completed: boolean; started: boolean; fraction?: number }[]): OverallProgress {
  const total = lessons.length;
  const completed = lessons.filter((lesson) => lesson.completed).length;
  const inProgress = lessons.filter((lesson) => !lesson.completed && lesson.started).length;
  const upcoming = total - completed - inProgress;
  const fractionSum = lessons.reduce(
    (sum, lesson) => sum + Math.min(1, Math.max(0, lesson.fraction ?? (lesson.completed ? 1 : 0))),
    0
  );
  return {
    percent: total === 0 ? 0 : Math.round((fractionSum / total) * 100),
    completed,
    total,
    inProgress,
    upcoming,
  };
}
