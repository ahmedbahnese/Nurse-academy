// Checklist items stored in course_lessons.checklist (jsonb array).
//
//   [{ "id": "c1", "text_ar": "...", "text_en": "..." }, ...]
//
// The student ticks items before the lesson test; progress lives in
// lesson_checklist_progress. Parsing is strict about shape and limits
// (max 30 items, ids are short slugs, texts max 300 chars) and drops
// anything malformed instead of failing the whole save — the lesson save
// itself must never break because of a checklist row.

export type ChecklistItem = { id: string; text_ar: string; text_en: string };

export const MAX_CHECKLIST_ITEMS = 30;
const ITEM_ID = /^[a-z0-9][a-z0-9_-]{0,39}$/;

function cleanItem(value: unknown): ChecklistItem | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const id = typeof row.id === "string" ? row.id.trim() : "";
  const textAr = typeof row.text_ar === "string" ? row.text_ar.trim().slice(0, 300) : "";
  const textEn = typeof row.text_en === "string" ? row.text_en.trim().slice(0, 300) : "";
  if (!ITEM_ID.test(id) || (!textAr && !textEn)) return null;
  return { id, text_ar: textAr, text_en: textEn };
}

// Batch 28 (Ahmed): source-sheet header lines must never appear as
// tickable checklist items — hospital/group name, department,
// "Competency Checklist", Nurse's name / Job Title / Unit fields and
// the Method of Evaluation Keys legend. Narrow patterns only, so real
// clinical steps mentioning e.g. a unit are never dropped.
const HEADER_PATTERNS: RegExp[] = [
  /andalusia/i,
  /al\s*salamah?/i,
  /\bamh\b/i,
  /competency\s*check\s*list/i,
  /competency\s+assessment/i,
  /nursing\s+(department|education)/i,
  /performance\s+criteria/i,
  /nurse'?s?\s+name/i,
  /(checker|employee|staff|evaluator|educator)\s+name/i,
  /job\s+title/i,
  /method\s*of\s*evaluation/i,
  /evaluation\s*keys/i,
  /signature/i,
  /^unit\s*:/i,
  /^0\.\s*$/
];

export function isChecklistHeaderItem(item: { text_ar: string; text_en: string }): boolean {
  const text = `${item.text_en} ${item.text_ar}`.trim();
  return HEADER_PATTERNS.some((pattern) => pattern.test(text));
}

/** Parse a checklist from a JSON string, a parsed array, or anything else. */
export function parseChecklist(value: unknown): ChecklistItem[] {
  let raw: unknown = value;
  if (typeof value === "string") {
    try {
      raw = JSON.parse(value);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const items: ChecklistItem[] = [];
  for (const entry of raw) {
    const item = cleanItem(entry);
    if (!item || seen.has(item.id) || isChecklistHeaderItem(item)) continue;
    seen.add(item.id);
    items.push(item);
    if (items.length >= MAX_CHECKLIST_ITEMS) break;
  }
  return items;
}

/** First free id ("c1".."c30") for a new item. */
export function nextChecklistItemId(existing: ChecklistItem[]): string {
  const used = new Set(existing.map((item) => item.id));
  for (let n = 1; n <= MAX_CHECKLIST_ITEMS; n++) {
    const id = `c${n}`;
    if (!used.has(id)) return id;
  }
  return `c${Date.now() % 100000}`;
}

/** True when every checklist item is ticked (an empty checklist is complete). */
export function isChecklistComplete(checklist: ChecklistItem[], doneItemIds: Set<string>): boolean {
  return checklist.every((item) => doneItemIds.has(item.id));
}
