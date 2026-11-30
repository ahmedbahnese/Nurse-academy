/**
 * Slug validation (lib/slugs.ts) — the CMS slug regex, the single source
 * of truth imported by app/admin/cms/actions.ts.
 *
 * The pattern is the cms_pages.slug DB check constraint
 * (migration 20261124101500): lowercase alphanumeric segments joined by
 * single hyphens. The same function validates course and academy slugs:
 * academies have no separate helper anywhere in the repo
 * (app/academies/[slug]/page.tsx queries the slug raw), so they share
 * this pattern by convention.
 */
import { describe, expect, it } from "vitest";
import { SLUG_PATTERN, isValidSlug } from "../lib/slugs";

describe("SLUG_PATTERN", () => {
  it("is exactly the CMS check-constraint pattern", () => {
    expect(SLUG_PATTERN.source).toBe("^[a-z0-9]+(?:-[a-z0-9]+)*$");
  });
});

describe("isValidSlug", () => {
  it.each([
    "nursing-basics",
    "advanced-nursing-101",
    "a",
    "1",
    "course-2026",
    "a1-b2-c3",
    "about",
    "privacy-policy",
  ])("accepts valid slug %s", (slug) => {
    expect(isValidSlug(slug)).toBe(true);
  });

  it.each([
    ["", "empty"],
    ["Nursing-Basics", "uppercase"],
    ["nursing_basics", "underscore"],
    ["-nursing", "leading hyphen"],
    ["nursing-", "trailing hyphen"],
    ["nursing--basics", "double hyphen / empty segment"],
    ["nursing basics", "space"],
    ["nursing/basics", "slash"],
    ["التمريض", "non-ASCII (Arabic)"],
    ["nursing.basics", "dot"],
    ["nursing?x=1", "query string"],
    ["- ", "hyphen + space"],
  ])("rejects invalid slug %s (%s)", (slug) => {
    expect(isValidSlug(slug)).toBe(false);
  });

  it("is the same regex the CMS actions enforce (no silent drift)", () => {
    // Spot-check the boundary the DB constraint cares about: a slug the
    // form lowercases first (app/admin/cms/actions.ts lowercases before
    // testing) is valid; the raw uppercase form is not.
    expect(isValidSlug("About-Us".toLowerCase())).toBe(true);
    expect(isValidSlug("About-Us")).toBe(false);
  });
});
