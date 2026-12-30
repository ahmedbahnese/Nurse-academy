import { randomUUID } from "node:crypto";
import type { createClient } from "@/lib/supabase/server";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

/**
 * Shared validation for the direct-to-storage lesson-resource upload
 * (Batch 31B): POST /api/instructor/upload-url issues a signed upload URL,
 * the browser PUTs the file straight to storage (bypassing the ~4.5 MB
 * Vercel function body limit that broke large videos through
 * /api/instructor/upload-resource), then POST /api/instructor/upload-complete
 * verifies the object and inserts the lesson_resources row.
 *
 * Limits mirror the private `course-resources` bucket and the existing
 * upload-resource route: 50 MB per file, bucket MIME allowlist only.
 * Server-side checks here are authoritative; the client pre-check in
 * MultiFileResourceUpload is a UX hint only.
 */
export const MAX_RESOURCE_BYTES = 50 * 1024 * 1024;

export const ALLOWED_RESOURCE_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "audio/mpeg",
  "audio/wav",
  "video/mp4",
  "video/webm",
]);

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export type ResourceUploadMeta = {
  courseId: string;
  lessonId: string;
  fileName: string;
  mimeType: string;
  size: number;
};

/** Validate upload metadata; returns an error code or the clean meta. */
export function validateResourceUploadMeta(body: unknown): { error: string } | { meta: ResourceUploadMeta } {
  if (!body || typeof body !== "object") return { error: "invalid" };
  const input = body as Record<string, unknown>;
  const courseId = typeof input.course_id === "string" ? input.course_id.trim() : "";
  const lessonId = typeof input.lesson_id === "string" ? input.lesson_id.trim() : "";
  const fileName = typeof input.file_name === "string" ? input.file_name.trim().slice(0, 160) : "";
  const mimeType = typeof input.mime_type === "string" ? input.mime_type.trim().toLowerCase() : "";
  const size = typeof input.size === "number" ? input.size : NaN;
  if (!isUuid(courseId) || !isUuid(lessonId) || !fileName) return { error: "invalid" };
  if (!Number.isInteger(size) || size <= 0 || size > MAX_RESOURCE_BYTES) return { error: "file-invalid" };
  if (!ALLOWED_RESOURCE_MIME_TYPES.has(mimeType)) return { error: "file-type-invalid" };
  return { meta: { courseId, lessonId, fileName, mimeType, size } };
}

/** Same path scheme as upload-resource: course/<courseId>/<lessonId>-<uuid>-<name>. */
export function buildResourceStoragePath(meta: ResourceUploadMeta): string {
  const safeName = meta.fileName.toLowerCase().replace(/[^a-z0-9._-]+/g, "-").slice(-120) || "resource";
  return `course/${meta.courseId}/${meta.lessonId}-${randomUUID()}-${safeName}`;
}

/**
 * A finalize request may only claim a path this flow could have issued for
 * exactly this course+lesson — never an arbitrary bucket object.
 */
export function isResourceStoragePathFor(path: unknown, courseId: string, lessonId: string): path is string {
  if (typeof path !== "string") return false;
  const prefix = `course/${courseId}/${lessonId}-`;
  if (!path.startsWith(prefix)) return false;
  const rest = path.slice(prefix.length);
  // <uuid>-<safe-name>, safe-name from buildResourceStoragePath's charset.
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}-[a-z0-9._-]+$/i.test(rest);
}

/**
 * The lesson must exist and belong to the claimed course (same check as
 * upload-resource). `supabase` is the caller's RLS-scoped server client.
 */
export async function lessonBelongsToCourse(
  supabase: SupabaseServerClient,
  courseId: string,
  lessonId: string
): Promise<boolean> {
  const { data: lesson } = await supabase.from("course_lessons").select("id,section_id").eq("id", lessonId).maybeSingle();
  if (!lesson) return false;
  const { data: section } = await supabase
    .from("course_sections")
    .select("id,course_id")
    .eq("id", lesson.section_id)
    .eq("course_id", courseId)
    .maybeSingle();
  return Boolean(section);
}
