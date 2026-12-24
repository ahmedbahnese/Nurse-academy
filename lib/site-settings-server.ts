// Admin-only site-settings reader (Batch 19). Kept separate from
// lib/site-settings.ts so client components importing the types/defaults
// never pull next/headers (via the SSR Supabase client) into the bundle.

import { unstable_cache } from "next/cache";
import { createClient } from "./supabase/server";
import { createPublicClient } from "./supabase/public";
import {
  DEFAULT_SITE_SETTINGS,
  sanitizeSiteSettings,
  type SiteSettings
} from "./site-settings";

export type SiteSettingsRows = {
  draft: SiteSettings;
  published: SiteSettings;
  draftUpdatedAt: string | null;
  publishedUpdatedAt: string | null;
  dirty: boolean;
};

/** Admin-only read of both rows (SSR client + RLS admin policy). */
export async function getSiteSettingsRows(): Promise<SiteSettingsRows> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("site_settings")
    .select("id,data,updated_at")
    .in("id", ["draft", "published"]);
  const rows = new Map((data ?? []).map((row) => [String(row.id), row]));
  const draftRow = rows.get("draft");
  const publishedRow = rows.get("published");
  const draft = sanitizeSiteSettings(draftRow?.data);
  const published = sanitizeSiteSettings(publishedRow?.data);
  return {
    draft,
    published,
    draftUpdatedAt: typeof draftRow?.updated_at === "string" ? draftRow.updated_at : null,
    publishedUpdatedAt: typeof publishedRow?.updated_at === "string" ? publishedRow.updated_at : null,
    dirty: JSON.stringify(draft) !== JSON.stringify(published)
  };
}


/**
 * Published settings, cached 60s (Batch 25): the root layout reads
 * this on every dynamic page, which previously cost a Supabase query
 * per request. CMS publish revalidates the "site-settings" tag, so a
 * publish is visible immediately; the 60s window only bounds edits
 * made outside the CMS. Any failure returns defaults.
 */
export const getPublishedSiteSettingsCached = unstable_cache(
  async (): Promise<SiteSettings> => {
    try {
      const supabase = createPublicClient();
      const { data, error } = await supabase
        .from("site_settings")
        .select("data")
        .eq("id", "published")
        .maybeSingle();
      if (error || !data) return structuredClone(DEFAULT_SITE_SETTINGS);
      return sanitizeSiteSettings((data as { data?: unknown }).data);
    } catch {
      return structuredClone(DEFAULT_SITE_SETTINGS);
    }
  },
  ["published-site-settings"],
  { revalidate: 60, tags: ["site-settings"] }
);
