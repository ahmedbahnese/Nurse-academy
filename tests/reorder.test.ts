import { describe, expect, it } from "vitest";
import {
  moveBy,
  moveLessonBy,
  moveLessonTo,
  moveSectionBy,
  moveSectionTo,
  reorderByTarget,
} from "../lib/reorder";

describe("moveBy", () => {
  it("swaps neighbours and no-ops at the edges (same reference)", () => {
    const items = ["a", "b", "c"];
    expect(moveBy(items, 1, -1)).toEqual(["b", "a", "c"]);
    expect(moveBy(items, 1, 1)).toEqual(["a", "c", "b"]);
    expect(moveBy(items, 0, -1)).toBe(items);
    expect(moveBy(items, 2, 1)).toBe(items);
  });
});

describe("reorderByTarget (live drag)", () => {
  it("places the dragged item before/after the target", () => {
    const items = ["a", "b", "c", "d"];
    expect(reorderByTarget(items, 0, 2, true)).toEqual(["b", "a", "c", "d"]);
    expect(reorderByTarget(items, 0, 2, false)).toEqual(["b", "c", "a", "d"]);
    expect(reorderByTarget(items, 3, 1, true)).toEqual(["a", "d", "b", "c"]);
    expect(reorderByTarget(items, 3, 1, false)).toEqual(["a", "b", "d", "c"]);
  });
  it("no-ops on self / already-in-place (same reference)", () => {
    const items = ["a", "b", "c"];
    expect(reorderByTarget(items, 1, 1, true)).toBe(items);
    expect(reorderByTarget(items, 1, 0, false)).toBe(items);
    expect(reorderByTarget(items, 1, 2, true)).toBe(items);
  });
});

const groups = () => [
  { id: "s1", lessonIds: ["l1", "l2"] },
  { id: "s2", lessonIds: ["l3"] },
  { id: "s3", lessonIds: [] as string[] },
];

describe("moveLessonTo", () => {
  it("reorders within a section", () => {
    expect(moveLessonTo(groups(), "l1", "s1", "l2", false)[0].lessonIds).toEqual(["l2", "l1"]);
  });
  it("moves across sections before/after a target lesson", () => {
    const next = moveLessonTo(groups(), "l1", "s2", "l3", true);
    expect(next[0].lessonIds).toEqual(["l2"]);
    expect(next[1].lessonIds).toEqual(["l1", "l3"]);
  });
  it("drops into an empty section (null target)", () => {
    const next = moveLessonTo(groups(), "l2", "s3", null, false);
    expect(next[2].lessonIds).toEqual(["l2"]);
    expect(next[0].lessonIds).toEqual(["l1"]);
  });
  it("no-ops when dropped on itself (same reference)", () => {
    const g = groups();
    expect(moveLessonTo(g, "l1", "s1", "l1", true)).toBe(g);
  });
});

describe("moveLessonBy (up/down buttons)", () => {
  it("steps inside the section, then crosses the boundary", () => {
    expect(moveLessonBy(groups(), "l2", -1)[0].lessonIds).toEqual(["l2", "l1"]);
    const down = moveLessonBy(groups(), "l2", 1); // last of s1 -> start of s2
    expect(down[0].lessonIds).toEqual(["l1"]);
    expect(down[1].lessonIds).toEqual(["l2", "l3"]);
    const up = moveLessonBy(groups(), "l3", -1); // first of s2 -> end of s1
    expect(up[0].lessonIds).toEqual(["l1", "l2", "l3"]);
    expect(up[1].lessonIds).toEqual([]);
  });
  it("no-ops at the very start/end", () => {
    const g = groups();
    expect(moveLessonBy(g, "l1", -1)).toBe(g);
    const g2 = [{ id: "s1", lessonIds: ["l1"] }];
    expect(moveLessonBy(g2, "l1", 1)).toBe(g2);
  });
});

describe("section moves", () => {
  it("drag + buttons reorder whole sections, lessons ride along", () => {
    expect(moveSectionTo(groups(), "s1", "s2", false).map((g) => g.id)).toEqual(["s2", "s1", "s3"]);
    expect(moveSectionBy(groups(), "s2", -1).map((g) => g.id)).toEqual(["s2", "s1", "s3"]);
    const g = groups();
    expect(moveSectionBy(g, "s1", -1)).toBe(g);
  });
});
