import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { deleteObject, headObject, isB2MediaEnabled } from "@/lib/b2-storage";
import { isMediaStoragePath, validateMediaUploadMeta } from "@/lib/media-upload";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * POST /api/admin/media-upload-complete — step 2 of direct-to-storage
 * admin media upload (Batch 33). After the browser PUTs the file to the
 * signed URL from /api/admin/media-upload-url, this endpoint
 * re-authorizes from scratch (admin effective role + MIME/size + path
 * shape), verifies the object actually exists in storage with the
 * claimed size, and only then inserts the media_assets row (same shape
 * as the legacy uploadMediaAction). Mirrors
 * POST /api/instructor/upload-complete (Batch 31B).
 *
 * Body (JSON): { file_name, mime_type, size, storage_path,
 *                provider: "supabase" | "b2" }
 *
 * Idempotent: a retry after a lost response finds the existing row for
 * the storage_path and returns it instead of inserting a duplicate.
 * If the row insert fails, the uploaded object is removed so storage and
 * the table stay in sync. An object whose finalize never arrives stays
 * orphaned in the private bucket — invisible in the media library
 * (delivery is by row id); it is never auto-deleted here.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  if (!user.roles.includes("admin")) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  const validated = validateMediaUploadMeta(body);
  if ("error" in validated) return NextResponse.json({ error: validated.error }, { status: 400 });
  const { meta } = validated;
  const input = body as Record<string, unknown>;
  const provider = input.provider === "b2" ? "b2" : input.provider === "supabase" ? "supabase" : null;
  if (!provider || !isMediaStoragePath(input.storage_path)) {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  const storagePath = input.storage_path;
  // A B2 finalize is only believable while B2 media is enabled; otherwise
  // the object would be undeliverable (delivery would sign Supabase URLs).
  if (provider === "b2" && !isB2MediaEnabled()) return NextResponse.json({ error: "media-upload-error" }, { status: 409 });

  const supabase = await createClient();

  // Idempotent retry: row already created for this exact object.
  const { data: existing } = await supabase
    .from("media_assets")
    .select("id")
    .eq("storage_path", storagePath)
    .maybeSingle();
  if (existing) {
    return NextResponse.json({ id: existing.id, storage_path: storagePath }, { status: 200 });
  }

  // Verify the object is really there with the claimed size before any
  // row points at it. Size mismatch = truncated/swapped upload: reject.
  let objectSize: number | null = null;
  try {
    if (provider === "b2") {
      const head = await headObject(storagePath);
      objectSize = head.exists ? head.size : null;
    } else {
      const { data: info, error: infoError } = await supabase.storage.from("course-resources").info(storagePath);
      objectSize = !infoError && info ? (info.size ?? null) : null;
    }
  } catch {
    objectSize = null;
  }
  if (objectSize === null || objectSize !== meta.size) {
    return NextResponse.json({ error: "media-upload-error" }, { status: 409 });
  }

  const result = await supabase
    .from("media_assets")
    .insert({
      owner_id: user.id,
      academy_id: null,
      course_id: null,
      storage_path: storagePath,
      file_name: meta.fileName,
      mime_type: meta.mimeType,
      byte_size: meta.size,
      is_private: true,
    })
    .select("id")
    .single();
  if (result.error) {
    // Keep storage and the table in sync: never leave an orphan object
    // behind a failed insert (best-effort; the row is what matters).
    if (provider === "b2") await deleteObject(storagePath).catch(() => undefined);
    else await supabase.storage.from("course-resources").remove([storagePath]);
    return NextResponse.json({ error: "media-save-error" }, { status: 500 });
  }
  return NextResponse.json({ id: result.data.id, storage_path: storagePath }, { status: 201 });
}
