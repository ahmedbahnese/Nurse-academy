"use server";

// Website CMS actions (Batch 19; draft->publish hardened Batch 33).
// Admin-only (requireRole + RLS private.is_admin()). Every save
// re-sanitizes server-side; the client JSON is never trusted. Publish
// copies draft -> published and revalidates the whole layout so
// header/footer/home/SEO refresh.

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

/**
 * Read one settings row. Returns null on error OR missing row —
 * Batch 33 fix: the old `?? {}` meant a failed/missing draft read
 * published factory defaults over the live site. Callers must fail
 * honestly instead of publishing/discarding from an empty object.
 */
async function readRow(id: "draft" | "published"): Promise<unknown | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("site_settings").select("data").eq("id", id).maybeSingle();
  if (error || !data) return null;
  return data.data;
}

export async function saveDraftAction(json: string): Promise<CmsActionResult> {
  const admin = await requireRole("admin");
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return { ok: false, error: "بيانات غير صالحة." };
  }
  const result = await writeRow("draft", parsed, admin.id);
  if (result.ok) {
    revalidatePath("/admin/website-cms");
    revalidatePath("/admin/website-cms/preview");
  }
  return result;
}

/**
 * «نشر فوري»: publish the draft site-wide. Batch 33: when the editor
 * passes its current JSON, save it as the draft first, then publish
 * that exact sanitized content — one click, no "save first" dead end
 * and no race between the saved draft and what gets published.
 * Without JSON, publishes the previously saved draft (and fails
 * honestly if no draft row exists instead of publishing defaults).
 */
export async function publishSettingsAction(json?: string): Promise<CmsActionResult> {
  const admin = await requireRole("admin");
  let draft: unknown;
  if (typeof json === "string" && json) {
    try {
      draft = JSON.parse(json);
    } catch {
      return { ok: false, error: "بيانات غير صالحة." };
    }
    const saved = await writeRow("draft", draft, admin.id);
    if (!saved.ok) return saved;
  } else {
    draft = await readRow("draft");
    if (draft === null) {
      return { ok: false, error: "لا توجد مسودة محفوظة لنشرها — احفظ المسودة أولًا." };
    }
  }
  const result = await writeRow("published", draft, admin.id);
  if (result.ok) {
    revalidateTag("site-settings");
    revalidatePath("/", "layout");
    revalidatePath("/admin/website-cms");
    revalidatePath("/admin/website-cms/preview");
    revalidatePath("/sitemap.xml");
  }
  return result;
}

/** Discard draft: reset it to the currently published settings. */
export async function discardDraftAction(): Promise<CmsActionResult> {
  const admin = await requireRole("admin");
  const published = await readRow("published");
  if (published === null) {
    return { ok: false, error: "تعذر قراءة الإعدادات المنشورة — لم تُغيَّر المسودة." };
  }
  const result = await writeRow("draft", published, admin.id);
  if (result.ok) {
    revalidatePath("/admin/website-cms");
    revalidatePath("/admin/website-cms/preview");
  }
  return result;
}
