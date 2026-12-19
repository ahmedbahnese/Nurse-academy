import { describe, expect, it } from "vitest";
import { dayStreak, overallProgress, weeklyActivity } from "../lib/learning-stats";

const TODAY = new Date("2026-11-30T10:00:00.000Z");

describe("weeklyActivity", () => {
  it("counts completed lessons per day over the last 7 days", () => {
    const result = weeklyActivity(
      [
        "2026-11-30T08:00:00.000Z",
        "2026-11-30T09:00:00.000Z",
        "2026-11-28T12:00:00.000Z",
        "2026-11-15T12:00:00.000Z", // outside both windows
      ],
      TODAY
    );
    expect(result.days).toHaveLength(7);
    expect(result.days[6]).toEqual({ key: "2026-11-30", date: new Date("2026-11-30T10:00:00.000Z"), count: 2 });
    expect(result.days[4].key).toBe("2026-11-28");
    expect(result.days[4].count).toBe(1);
    expect(result.days[0].count).toBe(0);
    expect(result.thisWeek).toBe(3);
    expect(result.lastWeek).toBe(0);
  });

  it("counts the previous week separately", () => {
    const result = weeklyActivity(["2026-11-20T08:00:00.000Z", "2026-11-21T08:00:00.000Z"], TODAY);
    expect(result.thisWeek).toBe(0);
    expect(result.lastWeek).toBe(2);
  });

  it("ignores invalid dates", () => {
    const result = weeklyActivity(["not-a-date"], TODAY);
    expect(result.thisWeek).toBe(0);
  });
});

describe("dayStreak", () => {
  it("counts consecutive days ending today", () => {
    expect(
      dayStreak(
        ["2026-11-30T08:00:00.000Z", "2026-11-29T08:00:00.000Z", "2026-11-28T08:00:00.000Z", "2026-11-26T08:00:00.000Z"],
        TODAY
      )
    ).toBe(3);
  });

  it("counts through yesterday when there is no activity today", () => {
    expect(dayStreak(["2026-11-29T08:00:00.000Z", "2026-11-28T08:00:00.000Z"], TODAY)).toBe(2);
  });

  it("returns 0 with no recent activity", () => {
    expect(dayStreak(["2026-11-20T08:00:00.000Z"], TODAY)).toBe(0);
    expect(dayStreak([], TODAY)).toBe(0);
  });
});

describe("overallProgress", () => {
  it("computes percent and buckets from lesson states", () => {
    expect(
      overallProgress([
        { completed: true, started: true },
        { completed: true, started: true },
        { completed: false, started: true },
        { completed: false, started: false },
      ])
    ).toEqual({ percent: 50, completed: 2, total: 4, inProgress: 1, upcoming: 1 });
  });

  it("returns 0 percent with no lessons", () => {
    expect(overallProgress([])).toEqual({ percent: 0, completed: 0, total: 0, inProgress: 0, upcoming: 0 });
  });

  it("averages real lesson fractions so partial checklist work counts (Batch 18)", () => {
    // 1 completed + 9/27 ticked + untouched = (1 + 1/3) / 3 = 44%
    expect(
      overallProgress([
        { completed: true, started: true, fraction: 1 },
        { completed: false, started: true, fraction: 9 / 27 },
        { completed: false, started: false, fraction: 0 },
      ])
    ).toEqual({ percent: 44, completed: 1, total: 3, inProgress: 1, upcoming: 1 });
  });
});
