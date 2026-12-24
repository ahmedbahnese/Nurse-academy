"use server";

// Website CMS actions (Batch 19). Admin-only (requireRole + RLS
// private.is_admin()). Every save re-sanitizes server-side; the client
// JSON is never trusted. Publish copies draft -> published and
// revalidates the whole layout so header/footer/home/SEO refresh.

import { revalidatePath, revalidateTag } from "next/cache";
import { requireRole } from "@/lib/auth";
import { sanitizeSiteSettings } from "@/lib/site-settings";
import { createClient } from "@/lib/supabase/server";

export type CmsActionResult = { ok: true } | { ok: false; error: string };

async function writeRow(
  id: "draft" | "published",
  data: unknown,
  userId: string
): Promise<CmsActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.from("site_settings").upsert({
    id,
    data: sanitizeSiteSettings(data),
    updated_by: userId,
    updated_at: new Date().toISOString()
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

async function readRow(id: "draft" | "published"): Promise<unknown> {
  const supabase = await createClient();
  const { data } = await supabase.from("site_settings").select("data").eq("id", id).maybeSingle();
  return data?.data ?? {};
}

export async function saveDraftAction(json: string): Promise<CmsActionResult> {
  const admin = await requireRole("admin");
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return { ok: false, error: "بيانات غير صالحة." };
  }
  return writeRow("draft", parsed, admin.id);
}

/** «نشر فوري»: copy the saved draft to published, site-wide. */
export async function publishSettingsAction(): Promise<CmsActionResult> {
  const admin = await requireRole("admin");
  const draft = await readRow("draft");
  const result = await writeRow("published", draft, admin.id);
  if (result.ok) { revalidateTag("site-settings"); revalidatePath("/", "layout"); }
  return result;
}

/** Discard draft: reset it to the currently published settings. */
export async function discardDraftAction(): Promise<CmsActionResult> {
  const admin = await requireRole("admin");
  const published = await readRow("published");
  return writeRow("draft", published, admin.id);
}
