// Pure reorder logic shared by every drag-and-drop editor (course builder
// sections/lessons, exam questions/options, checklist items, CMS lists).
// No React, no DOM — unit-tested in tests/reorder.test.ts. Every function
// returns a NEW array on a real move and the SAME reference on a no-op, so
// callers can cheaply detect "nothing changed, don't save".

/** Move the item at `index` one step (delta -1/+1). No-op at the edges. */
export function moveBy<T>(items: readonly T[], index: number, delta: -1 | 1): T[] {
  const target = index + delta;
  if (index < 0 || index >= items.length || target < 0 || target >= items.length) {
    return items as T[];
  }
  const next = [...items];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

/**
 * Live-drag reorder: place the dragged item just before/after the target
 * item. Indices are positions in the CURRENT array (the array re-renders
 * after every move during a drag, so both indices are re-read each time).
 */
export function reorderByTarget<T>(
  items: readonly T[],
  draggedIndex: number,
  targetIndex: number,
  before: boolean
): T[] {
  if (
    draggedIndex < 0 || draggedIndex >= items.length ||
    targetIndex < 0 || targetIndex >= items.length ||
    draggedIndex === targetIndex
  ) {
    return items as T[];
  }
  let insertAt = before ? targetIndex : targetIndex + 1;
  if (draggedIndex < insertAt) insertAt -= 1;
  if (insertAt === draggedIndex) return items as T[];
  const next = [...items];
  const [moved] = next.splice(draggedIndex, 1);
  next.splice(insertAt, 0, moved);
  return next;
}

export type LessonGroup = { id: string; lessonIds: string[] };

function cloneGroups<G extends LessonGroup>(groups: readonly G[]): G[] {
  return groups.map((group) => ({ ...group, lessonIds: [...group.lessonIds] }));
}

/**
 * Move a lesson to just before/after `targetLessonId` in
 * `targetSectionId`, or to the end of that section when
 * `targetLessonId` is null (drop on empty section space). Works within
 * and across sections.
 */
export function moveLessonTo<G extends LessonGroup>(
  groups: readonly G[],
  lessonId: string,
  targetSectionId: string,
  targetLessonId: string | null,
  before: boolean
): G[] {
  if (targetLessonId === lessonId) return groups as G[];
  const next = cloneGroups(groups);
  const source = next.find((group) => group.lessonIds.includes(lessonId));
  const target = next.find((group) => group.id === targetSectionId);
  if (!source || !target) return groups as G[];
  source.lessonIds = source.lessonIds.filter((id) => id !== lessonId);
  let insertAt = target.lessonIds.length;
  if (targetLessonId) {
    const targetIndex = target.lessonIds.indexOf(targetLessonId);
    if (targetIndex < 0) return groups as G[];
    insertAt = before ? targetIndex : targetIndex + 1;
  }
  target.lessonIds.splice(insertAt, 0, lessonId);
  const unchanged = next.every(
    (group, i) =>
      group.id === groups[i].id &&
      group.lessonIds.length === groups[i].lessonIds.length &&
      group.lessonIds.every((id, j) => id === groups[i].lessonIds[j])
  );
  return unchanged ? (groups as G[]) : next;
}

/**
 * Up/down-button move for a lesson: one step inside its section, crossing
 * into the neighbouring section at the boundary (end of the previous
 * section going up, start of the next section going down).
 */
export function moveLessonBy<G extends LessonGroup>(
  groups: readonly G[],
  lessonId: string,
  delta: -1 | 1
): G[] {
  const sectionIndex = groups.findIndex((group) => group.lessonIds.includes(lessonId));
  if (sectionIndex < 0) return groups as G[];
  const lessonIndex = groups[sectionIndex].lessonIds.indexOf(lessonId);
  const neighbour = lessonIndex + delta;
  if (neighbour >= 0 && neighbour < groups[sectionIndex].lessonIds.length) {
    const next = cloneGroups(groups);
    const ids = next[sectionIndex].lessonIds;
    [ids[lessonIndex], ids[neighbour]] = [ids[neighbour], ids[lessonIndex]];
    return next;
  }
  const targetSection = groups[sectionIndex + delta];
  if (!targetSection) return groups as G[];
  return delta === -1
    ? moveLessonTo(groups, lessonId, targetSection.id, null, false)
    : moveLessonTo(groups, lessonId, targetSection.id, targetSection.lessonIds[0] ?? null, true);
}

/** Live-drag reorder of whole sections (groups) by target section. */
export function moveSectionTo<G extends LessonGroup>(
  groups: readonly G[],
  sectionId: string,
  targetSectionId: string,
  before: boolean
): G[] {
  const from = groups.findIndex((group) => group.id === sectionId);
  const to = groups.findIndex((group) => group.id === targetSectionId);
  return reorderByTarget(groups, from, to, before);
}

/** Up/down-button move for a whole section. */
export function moveSectionBy<G extends LessonGroup>(
  groups: readonly G[],
  sectionId: string,
  delta: -1 | 1
): G[] {
  return moveBy(groups, groups.findIndex((group) => group.id === sectionId), delta);
}
