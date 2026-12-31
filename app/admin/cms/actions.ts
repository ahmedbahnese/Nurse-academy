"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { sanitizeLessonHtml } from "@/lib/sanitize";
import { isValidSlug } from "@/lib/slugs";
import { createClient } from "@/lib/supabase/server";
import type { CmsPageStatus } from "@/lib/supabase/types";

const STATUSES: CmsPageStatus[] = ["draft", "published", "archived"];

function text(formData: FormData, key: string, max = 5000) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function uuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function validStatus(value: string): value is CmsPageStatus {
  return (STATUSES as string[]).includes(value);
}

type PageFields = {
  slug: string;
  title_ar: string;
  title_en: string;
  body_ar: string;
  body_en: string;
  status: CmsPageStatus;
};

function pageFields(formData: FormData): PageFields | null {
  const status = text(formData, "status", 20);
  const fields: PageFields = {
    slug: text(formData, "slug", 160).toLowerCase(),
    title_ar: text(formData, "title_ar", 160),
    title_en: text(formData, "title_en", 160),
    // Bodies are rich HTML from the Tiptap editor: sanitize server-side on
    // every save, the same as lesson content (lib/sanitize.ts).
    body_ar: sanitizeLessonHtml(text(formData, "body_ar", 100000)),
    body_en: sanitizeLessonHtml(text(formData, "body_en", 100000)),
    status: validStatus(status) ? status : "draft"
  };
  if (!fields.slug || !isValidSlug(fields.slug) || !fields.title_ar || !fields.title_en) return null;
  return fields;
}

async function slugTaken(supabase: Awaited<ReturnType<typeof createClient>>, slug: string, excludeId?: string) {
  let query = supabase.from("cms_pages").select("id").eq("slug", slug).limit(1);
  if (excludeId) query = query.neq("id", excludeId);
  const { data } = await query.maybeSingle();
  return Boolean(data);
}

export async function createCmsPageAction(formData: FormData): Promise<never> {
  const admin = await requireRole("admin");
  const fields = pageFields(formData);
  if (!fields) redirect("/admin/cms/new?status=invalid-page");
  const supabase = await createClient();
  if (await slugTaken(supabase, fields.slug)) redirect("/admin/cms/new?status=slug-taken");
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from("cms_pages")
    .insert({
      ...fields,
      published_at: fields.status === "published" ? now : null,
      created_by: admin.id
    })
    .select("id")
    .single();
  if (error || !data) {
    // Unique-violation race on slug (the DB check constraint + unique index
    // are the backstop for the pre-check above).
    if (error?.code === "23505") redirect("/admin/cms/new?status=slug-taken");
    redirect("/admin/cms/new?status=page-error");
  }
  revalidatePath("/admin/cms");
  if (fields.status === "published") { revalidatePath(`/cms/${fields.slug}`); revalidatePath("/sitemap.xml"); }
  redirect(`/admin/cms/${data.id}?status=page-saved`);
}

export async function updateCmsPageAction(formData: FormData): Promise<never> {
  await requireRole("admin");
  const id = text(formData, "page_id", 80);
  const fields = pageFields(formData);
  if (!uuid(id) || !fields) redirect(`/admin/cms/${uuid(id) ? id : ""}?status=invalid-page`);
  const supabase = await createClient();
  const { data: existing } = await supabase.from("cms_pages").select("id,slug,status,published_at").eq("id", id).maybeSingle();
  if (!existing) redirect("/admin/cms?status=page-not-found");
  if (await slugTaken(supabase, fields.slug, id)) redirect(`/admin/cms/${id}?status=slug-taken`);
  const now = new Date().toISOString();
  const payload = {
    ...fields,
    // Publishing stamps published_at; moving back to draft/archived clears it.
    published_at: fields.status === "published" ? (existing.published_at ?? now) : null,
    updated_at: now
  };
  const { error } = await supabase.from("cms_pages").update(payload).eq("id", id);
  if (error) {
    if (error.code === "23505") redirect(`/admin/cms/${id}?status=slug-taken`);
    redirect(`/admin/cms/${id}?status=page-error`);
  }
  revalidatePath("/admin/cms");
  revalidatePath(`/cms/${fields.slug}`);
  revalidatePath("/sitemap.xml");
  if (existing.slug !== fields.slug) revalidatePath(`/cms/${existing.slug}`);
  redirect(`/admin/cms/${id}?status=page-saved`);
}

export async function publishCmsPageAction(formData: FormData): Promise<never> {
  await requireRole("admin");
  const id = text(formData, "page_id", 80);
  if (!uuid(id)) redirect("/admin/cms?status=invalid-page");
  const supabase = await createClient();
  const { data: existing } = await supabase.from("cms_pages").select("id,slug").eq("id", id).maybeSingle();
  if (!existing) redirect("/admin/cms?status=page-not-found");
  const { error } = await supabase
    .from("cms_pages")
    .update({ status: "published", published_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) redirect(`/admin/cms/${id}?status=page-error`);
  revalidatePath("/admin/cms");
  revalidatePath(`/cms/${existing.slug}`);
  revalidatePath("/sitemap.xml");
  redirect(`/admin/cms/${id}?status=page-published`);
}

export async function unpublishCmsPageAction(formData: FormData): Promise<never> {
  await requireRole("admin");
  const id = text(formData, "page_id", 80);
  if (!uuid(id)) redirect("/admin/cms?status=invalid-page");
  const supabase = await createClient();
  const { data: existing } = await supabase.from("cms_pages").select("id,slug").eq("id", id).maybeSingle();
  if (!existing) redirect("/admin/cms?status=page-not-found");
  const { error } = await supabase
    .from("cms_pages")
    .update({ status: "draft", published_at: null, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) redirect(`/admin/cms/${id}?status=page-error`);
  revalidatePath("/admin/cms");
  revalidatePath(`/cms/${existing.slug}`);
  revalidatePath("/sitemap.xml");
  redirect(`/admin/cms/${id}?status=page-unpublished`);
}
