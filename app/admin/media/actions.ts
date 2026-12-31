"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { randomUUID } from "node:crypto";
import { requireRole } from "@/lib/auth";
import { deleteObject, isB2MediaEnabled } from "@/lib/b2-storage";
import { guardUpload } from "@/lib/free-tier-server";
import { createClient } from "@/lib/supabase/server";

const MAX_MEDIA_BYTES = 50 * 1024 * 1024;

const ALLOWED_MEDIA_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "audio/mpeg",
  "audio/wav",
  "video/mp4",
  "video/webm"
]);

function text(formData: FormData, key: string, max = 80) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function uuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

/**
 * Legacy proxied upload (small-file fallback only since Batch 33 — the
 * primary flow is direct-to-storage via /api/admin/media-upload-url +
 * media-upload-complete, because this server action's request body is
 * capped at ~4.5 MB by Vercel). Upload a file to the private
 * `course-resources` bucket and record it in media_assets. MIME type and
 * size are validated here on the server (the bucket also enforces its
 * own 50MB limit + MIME allowlist), never client-only.
 *
 * LIVE PREREQUISITE (staged, not applied): the bucket's storage policies
 * only allow object names matching ^course/<course-uuid>/... — media objects
 * live under media/<uuid>-<name> and need the staged migration
 * 20261130020000_media_storage_policies.sql before uploads succeed live.
 * Until it is applied, uploads fail honestly with ?status=media-upload-error.
 */
export async function uploadMediaAction(formData: FormData): Promise<never> {
  const admin = await requireRole("admin");
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0 || file.size > MAX_MEDIA_BYTES) {
    redirect("/admin/media?status=file-invalid");
  }
  if (!ALLOWED_MEDIA_MIME_TYPES.has(file.type)) {
    redirect("/admin/media?status=file-type-invalid");
  }
  const safeName = file.name.toLowerCase().replace(/[^a-z0-9._-]+/g, "-").slice(-120) || "file";
  const storagePath = `media/${randomUUID()}-${safeName}`;
  const supabase = await createClient();
  const guard = await guardUpload(supabase, admin.id, file.size);
  if (!guard.ok) redirect(`/admin/media?status=${guard.error}`);
  const upload = await supabase.storage.from("course-resources").upload(storagePath, file, { contentType: file.type, upsert: false });
  if (upload.error) redirect("/admin/media?status=media-upload-error");
  const { error } = await supabase.from("media_assets").insert({
    owner_id: admin.id,
    academy_id: null,
    course_id: null,
    storage_path: storagePath,
    file_name: file.name.slice(0, 160),
    mime_type: file.type,
    byte_size: file.size,
    is_private: true
  });
  if (error) {
    // Keep storage and the table in sync: never leave an orphan object.
    await supabase.storage.from("course-resources").remove([storagePath]);
    redirect("/admin/media?status=media-save-error");
  }
  revalidatePath("/admin/media");
  redirect("/admin/media?status=media-saved");
}

/**
 * Delete a media asset: remove the storage object first, then the row.
 * Admin-only. A missing storage object does not block the row delete.
 */
export async function deleteMediaAction(formData: FormData): Promise<never> {
  await requireRole("admin");
  const id = text(formData, "asset_id", 80);
  if (!uuid(id)) redirect("/admin/media?status=invalid-media");
  const supabase = await createClient();
  const { data: asset } = await supabase.from("media_assets").select("id,storage_path").eq("id", id).maybeSingle();
  if (!asset) redirect("/admin/media?status=media-not-found");
  if (asset.storage_path) {
    // Batch 33: while B2 media is enabled the object may live only in B2
    // (uploaded direct-to-B2) or in both (migrated) — remove from B2 too,
    // otherwise the row delete would orphan the B2 object forever.
    if (isB2MediaEnabled()) {
      try {
        await deleteObject(asset.storage_path);
      } catch {
        redirect("/admin/media?status=media-delete-error");
      }
    }
    const removed = await supabase.storage.from("course-resources").remove([asset.storage_path]);
    if (removed.error && !/not found|no such/i.test(removed.error.message)) {
      redirect("/admin/media?status=media-delete-error");
    }
  }
  const { error } = await supabase.from("media_assets").delete().eq("id", id);
  if (error) redirect("/admin/media?status=media-delete-error");
  revalidatePath("/admin/media");
  redirect("/admin/media?status=media-deleted");
}
