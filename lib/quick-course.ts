/**
 * Paste-to-topics parser for the quick course creator.
 *
 * Input: one topic per line. An optional trailing `| <minutes>` sets the
 * lesson duration, e.g. `الحقن العضلي | 10`. Lines are kept in order —
 * the paste order IS the course order (sections + lessons are created
 * with positions 0..N automatically).
 *
 * Titles longer than 160 characters are reported as errors instead of
 * being silently truncated.
 */

export type ParsedTopic = {
  title_ar: string;
  duration_minutes: number | null;
};

export type TopicParseResult = {
  topics: ParsedTopic[];
  /** Human-readable problems, one per bad line (Arabic). */
  errors: string[];
};

export const MAX_TOPICS = 100;
export const MAX_TOPIC_LENGTH = 160;

export function parseTopicList(input: string): TopicParseResult {
  const topics: ParsedTopic[] = [];
  const errors: string[] = [];
  const lines = input.split(/\r?\n/);
  for (const [index, rawLine] of lines.entries()) {
    const line = rawLine.trim();
    if (!line) continue;
    const label = `السطر ${index + 1}`;
    if (topics.length >= MAX_TOPICS) {
      errors.push(`تم تجاهل باقي المواضيع بعد ${MAX_TOPICS} موضوعًا (الحد الأقصى).`);
      break;
    }
    let title = line;
    let duration_minutes: number | null = null;
    const pipe = line.lastIndexOf("|");
    if (pipe > 0) {
      const right = line.slice(pipe + 1).trim().replace(/\s*(دقيقة|دقائق|د)$/, "").trim();
      const minutes = Number(right);
      if (right !== "" && Number.isInteger(minutes) && minutes >= 1 && minutes <= 600) {
        title = line.slice(0, pipe).trim();
        duration_minutes = minutes;
      }
    }
    if (!title) {
      errors.push(`${label}: الموضوع فارغ.`);
      continue;
    }
    if (title.length > MAX_TOPIC_LENGTH) {
      errors.push(`${label}: عنوان الموضوع أطول من ${MAX_TOPIC_LENGTH} حرفًا.`);
      continue;
    }
    topics.push({ title_ar: title, duration_minutes });
  }
  return { topics, errors };
}

/**
 * Turn an English title into a URL slug. Returns "" when nothing usable
 * remains (caller falls back to a generated slug).
 */
export function slugifyTitle(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

/** Pick the first unused slug: base, base-2, base-3, ... */
export function resolveUniqueSlug(base: string, taken: Set<string>): string {
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base}-${n}`)) n += 1;
  return `${base}-${n}`;
}
