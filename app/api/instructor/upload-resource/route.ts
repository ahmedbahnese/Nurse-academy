import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { getCurrentUser } from "@/lib/auth";
import { guardUpload } from "@/lib/free-tier-server";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

// Same limits as the private `course-resources` bucket
// (20261124103000_private_course_resources_storage.sql) and the existing
// single-file server action: 50 MB per file, bucket allowlist only.
// Validation here is authoritative — the client pre-check in
// MultiFileResourceUpload is a UX hint only and is never trusted.
const MAX_BYTES = 50 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "audio/mpeg",
  "audio/wav",
  "video/mp4",
  "video/webm",
]);

function uuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

// POST /api/instructor/upload-resource — one file per request, called once
// per file by MultiFileResourceUpload so each file gets its own progress,
// cancel and retry. Keeps the existing private bucket + signed-URL flow, the
// existing storage path scheme (course/<courseId>/<lessonId>-<uuid>-<name>)
// and the existing lesson_resources row shape. Auth errors are JSON (not
// redirects) because this endpoint is called via XHR.
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  if (!user.roles.includes("admin") && !user.roles.includes("teacher")) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "file-invalid" }, { status: 400 });
  }
  const courseId = typeof formData.get("course_id") === "string" ? (formData.get("course_id") as string).trim() : "";
  const lessonId = typeof formData.get("lesson_id") === "string" ? (formData.get("lesson_id") as string).trim() : "";
  const file = formData.get("file");
  if (!uuid(courseId) || !uuid(lessonId)) return NextResponse.json({ error: "invalid" }, { status: 400 });
  if (!(file instanceof File) || file.size === 0 || file.size > MAX_BYTES) {
    return NextResponse.json({ error: "file-invalid" }, { status: 400 });
  }
  if (!ALLOWED_MIME_TYPES.has(file.type)) {
    return NextResponse.json({ error: "file-type-invalid" }, { status: 400 });
  }

  const supabase = await createClient();
  const guard = await guardUpload(supabase, user.id, file.size);
  if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });
  const { data: lesson } = await supabase.from("course_lessons").select("id,section_id").eq("id", lessonId).maybeSingle();
  if (!lesson) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const { data: section } = await supabase.from("course_sections").select("id,course_id").eq("id", lesson.section_id).eq("course_id", courseId).maybeSingle();
  if (!section) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  const safeName = file.name.toLowerCase().replace(/[^a-z0-9._-]+/g, "-").slice(-120) || "resource";
  const storagePath = `course/${courseId}/${lessonId}-${randomUUID()}-${safeName}`;
  const upload = await supabase.storage.from("course-resources").upload(storagePath, file, { contentType: file.type, upsert: false });
  if (upload.error) return NextResponse.json({ error: "file-upload-error" }, { status: 502 });

  const resourceType = file.type.startsWith("video/") ? "video" : "file";
  const result = await supabase
    .from("lesson_resources")
    .insert({ lesson_id: lessonId, title_ar: file.name.slice(0, 160), title_en: file.name.slice(0, 160), resource_type: resourceType, storage_path: storagePath, is_public: false, position: 0 })
    .select("id")
    .single();
  if (result.error) {
    await supabase.storage.from("course-resources").remove([storagePath]);
    return NextResponse.json({ error: "resource-save-error" }, { status: 500 });
  }
  return NextResponse.json({ id: result.data.id, title: file.name, resource_type: resourceType, storage_path: storagePath }, { status: 201 });
}
