import { randomUUID } from "node:crypto";
import { ALLOWED_RESOURCE_MIME_TYPES, MAX_RESOURCE_BYTES } from "./resource-upload";

/**
 * Shared validation for the direct-to-storage admin media-library upload
 * (Batch 33): POST /api/admin/media-upload-url issues a signed upload URL,
 * the browser PUTs the bytes straight to storage (bypassing the ~4.5 MB
 * Vercel function body limit that broke large files through the
 * uploadMediaAction server action), then
 * POST /api/admin/media-upload-complete verifies the object and inserts
 * the media_assets row. Mirrors the Batch 31B instructor flow.
 *
 * Limits mirror the private `course-resources` bucket and the legacy
 * server action: 50 MB per file, bucket MIME allowlist only.
 * Server-side checks here are authoritative; the client pre-check in
 * MediaManager is a UX hint only.
 */
export const MAX_MEDIA_BYTES = MAX_RESOURCE_BYTES;
export const ALLOWED_MEDIA_MIME_TYPES = ALLOWED_RESOURCE_MIME_TYPES;

export type MediaUploadMeta = {
  fileName: string;
  mimeType: string;
  size: number;
};

/** Validate upload metadata; returns an error code or the clean meta. */
export function validateMediaUploadMeta(body: unknown): { error: string } | { meta: MediaUploadMeta } {
  if (!body || typeof body !== "object") return { error: "invalid" };
  const input = body as Record<string, unknown>;
  const fileName = typeof input.file_name === "string" ? input.file_name.trim().slice(0, 160) : "";
  const mimeType = typeof input.mime_type === "string" ? input.mime_type.trim().toLowerCase() : "";
  const size = typeof input.size === "number" ? input.size : NaN;
  if (!fileName) return { error: "invalid" };
  if (!Number.isInteger(size) || size <= 0 || size > MAX_MEDIA_BYTES) return { error: "file-invalid" };
  if (!ALLOWED_MEDIA_MIME_TYPES.has(mimeType)) return { error: "file-type-invalid" };
  return { meta: { fileName, mimeType, size } };
}

/** Same path scheme as the legacy server action: media/<uuid>-<safe-name>. */
export function buildMediaStoragePath(meta: MediaUploadMeta): string {
  const safeName = meta.fileName.toLowerCase().replace(/[^a-z0-9._-]+/g, "-").slice(-120) || "file";
  return `media/${randomUUID()}-${safeName}`;
}

/**
 * A finalize request may only claim a path this flow could have issued —
 * never an arbitrary bucket object (e.g. a course resource).
 */
export function isMediaStoragePath(path: unknown): path is string {
  if (typeof path !== "string" || !path.startsWith("media/")) return false;
  const rest = path.slice("media/".length);
  // <uuid>-<safe-name>, safe-name from buildMediaStoragePath's charset.
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}-[a-z0-9._-]+$/i.test(rest);
}
