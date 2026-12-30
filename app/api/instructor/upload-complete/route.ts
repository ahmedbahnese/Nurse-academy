import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { deleteObject, headObject, isB2MediaEnabled } from "@/lib/b2-storage";
import { isResourceStoragePathFor, lessonBelongsToCourse, validateResourceUploadMeta } from "@/lib/resource-upload";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * POST /api/instructor/upload-complete — step 2 of direct-to-storage
 * upload (Batch 31B). After the browser PUTs the file to the signed URL
 * from /api/instructor/upload-url, this endpoint re-authorizes from
 * scratch (auth + lesson-in-course + MIME/size + path shape), verifies
 * the object actually exists in storage with the claimed size, and only
 * then inserts the lesson_resources row (same shape as upload-resource).
 *
 * Body (JSON): { course_id, lesson_id, file_name, mime_type, size,
 *                storage_path, provider: "supabase" | "b2" }
 *
 * Idempotent: a retry after a lost response finds the existing row for
 * the storage_path and returns it instead of inserting a duplicate.
 * If the row insert fails, the uploaded object is removed so storage and
 * the table stay in sync (same rule as upload-resource). An object whose
 * finalize never arrives stays orphaned in the private bucket — invisible
 * to students (delivery is by row id) and listed by the migration script's
 * verification step; it is never auto-deleted here.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  if (!user.roles.includes("admin") && !user.roles.includes("teacher")) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  const validated = validateResourceUploadMeta(body);
  if ("error" in validated) return NextResponse.json({ error: validated.error }, { status: 400 });
  const { meta } = validated;
  const input = body as Record<string, unknown>;
  const provider = input.provider === "b2" ? "b2" : input.provider === "supabase" ? "supabase" : null;
  if (!provider || !isResourceStoragePathFor(input.storage_path, meta.courseId, meta.lessonId)) {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  const storagePath = input.storage_path;
  // A B2 finalize is only believable while B2 media is enabled; otherwise
  // the object would be undeliverable (delivery would sign Supabase URLs).
  if (provider === "b2" && !isB2MediaEnabled()) return NextResponse.json({ error: "file-upload-error" }, { status: 409 });

  const supabase = await createClient();
  if (!(await lessonBelongsToCourse(supabase, meta.courseId, meta.lessonId))) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  // Idempotent retry: row already created for this exact object.
  const { data: existing } = await supabase
    .from("lesson_resources")
    .select("id,resource_type")
    .eq("storage_path", storagePath)
    .eq("lesson_id", meta.lessonId)
    .maybeSingle();
  if (existing) {
    return NextResponse.json({ id: existing.id, title: meta.fileName, resource_type: existing.resource_type, storage_path: storagePath }, { status: 200 });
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
    return NextResponse.json({ error: "file-upload-error" }, { status: 409 });
  }

  const resourceType = meta.mimeType.startsWith("video/") ? "video" : "file";
  const result = await supabase
    .from("lesson_resources")
    .insert({ lesson_id: meta.lessonId, title_ar: meta.fileName, title_en: meta.fileName, resource_type: resourceType, storage_path: storagePath, is_public: false, position: 0 })
    .select("id")
    .single();
  if (result.error) {
    // Keep storage and the table in sync: never leave an orphan object
    // behind a failed insert (best-effort; the row is what matters).
    if (provider === "b2") await deleteObject(storagePath).catch(() => undefined);
    else await supabase.storage.from("course-resources").remove([storagePath]);
    return NextResponse.json({ error: "resource-save-error" }, { status: 500 });
  }
  return NextResponse.json({ id: result.data.id, title: meta.fileName, resource_type: resourceType, storage_path: storagePath }, { status: 201 });
}
