// Admin-only site-settings reader (Batch 19). Kept separate from
// lib/site-settings.ts so client components importing the types/defaults
// never pull next/headers (via the SSR Supabase client) into the bundle.

import { createClient } from "./supabase/server";
import {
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

