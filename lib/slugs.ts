/**
 * Shared slug validation — the single source of truth for the slug regex.
 *
 * The pattern is the CMS `cms_pages.slug` DB check constraint
 * (`^[a-z0-9]+(?:-[a-z0-9]+)*$`, migration 20261124101500) and is also the
 * pattern course slugs and academy slugs must satisfy: lowercase
 * letters/digits, hyphen-separated segments, no leading/trailing hyphen,
 * no empty segments, no uppercase, no underscores, no non-ASCII.
 *
 * It was previously duplicated as an identical local const/function in
 * four places — app/admin/cms/actions.ts (SLUG_PATTERN),
 * app/courses/actions.ts, app/assignments/actions.ts and
 * app/dashboard/actions.ts (validSlug). The CMS actions import this module
 * so tests/slug.test.ts tests the real regex, not a copy; the other three
 * copies are intentionally left untouched (coordinator follow-up) — they
 * use the identical pattern, verified by grep.
 */

/** Lowercase alphanumeric segments joined by single hyphens. */
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Validate a CMS / course / academy slug. The same function validates
 * academy slugs: academies have no separate helper anywhere in the repo
 * (app/academies/[slug]/page.tsx queries the slug raw), so they share
 * this pattern by convention.
 */
export function isValidSlug(value: string): boolean {
  return SLUG_PATTERN.test(value);
}
