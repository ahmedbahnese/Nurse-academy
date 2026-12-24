/**
 * Batch 26 — admin control hub inventory (lib/admin-hub.ts).
 * Every hub card must point at a real route in app/ (no dead links),
 * hrefs are unique, and the client search filter matches Arabic,
 * English and keyword terms.
 */
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ADMIN_HUB_GROUPS, ADMIN_HUB_ITEMS, filterAdminHubItems } from "../lib/admin-hub";

describe("admin hub inventory", () => {
  it("every href resolves to an existing app route", () => {
    for (const item of ADMIN_HUB_ITEMS) {
      const page = join(process.cwd(), "app", item.href, "page.tsx");
      // Dynamic segment fallback (e.g. /admin/preview/student -> app/admin/preview/[role]/page.tsx).
      const parent = join(process.cwd(), "app", item.href, "..");
      const dynamicPage = existsSync(parent)
        ? readdirSync(parent).filter((name) => name.startsWith("[")).map((name) => join(parent, name, "page.tsx")).find((candidate) => existsSync(candidate))
        : undefined;
      expect(existsSync(page) || Boolean(dynamicPage), `${item.href} -> ${page}`).toBe(true);
    }
  });

  it("hrefs are unique and groups are known", () => {
    const hrefs = ADMIN_HUB_ITEMS.map((item) => item.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
    const groupIds = new Set(ADMIN_HUB_GROUPS.map((group) => group.id));
    for (const item of ADMIN_HUB_ITEMS) expect(groupIds.has(item.group)).toBe(true);
  });

  it("filter matches Arabic, English and keywords; empty query returns all", () => {
    expect(filterAdminHubItems(ADMIN_HUB_ITEMS, "")).toHaveLength(ADMIN_HUB_ITEMS.length);
    expect(filterAdminHubItems(ADMIN_HUB_ITEMS, "وسائط").map((i) => i.href)).toContain("/admin/media");
    expect(filterAdminHubItems(ADMIN_HUB_ITEMS, "MEDIA").map((i) => i.href)).toContain("/admin/media");
    expect(filterAdminHubItems(ADMIN_HUB_ITEMS, "إعلانات").map((i) => i.href)).toContain("/admin/website-cms");
    expect(filterAdminHubItems(ADMIN_HUB_ITEMS, "لا-يوجد-هذا")).toHaveLength(0);
  });
});
