import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { isB2MediaEnabled, presignPutUrl } from "@/lib/b2-storage";
import { buildMediaStoragePath, validateMediaUploadMeta } from "@/lib/media-upload";
import { guardUpload } from "@/lib/free-tier-server";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * POST /api/admin/media-upload-url — step 1 of direct-to-storage admin
 * media upload (Batch 33). The legacy uploadMediaAction server action
 * proxies the file bytes through a Vercel function, which rejects bodies
 * over ~4.5 MB before our code runs, so large media could never upload.
 * Here the function only authorizes + signs; the browser PUTs the bytes
 * straight to storage, then calls /api/admin/media-upload-complete.
 * Mirrors POST /api/instructor/upload-url (Batch 31B).
 *
 * Body (JSON): { file_name, mime_type, size }
 * Response: { provider, upload_url, storage_path, method: "PUT", headers }
 *   - provider "b2" (only when B2_MEDIA_ENABLED=1): raw PUT of the file
 *     with the signed Content-Type header. The B2 bucket needs a CORS rule
 *     allowing PUT from the site origin (see docs/B2-STORAGE.md).
 *   - provider "supabase": PUT multipart FormData exactly like
 *     supabase-js uploadToSignedUrl (cacheControl field + file part) with
 *     header x-upsert: false. createSignedUploadUrl runs under the
 *     caller's RLS storage policies, same as the legacy action.
 *
 * Admin-only (effective roles, so role preview blocks it), MIME
 * allowlist, size <= 50 MB. Nothing is written here — an issued-but-unused
 * URL leaves no row and no object.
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

  const guard = await guardUpload(await createClient(), user.id, meta.size);
  if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });
  const storagePath = buildMediaStoragePath(meta);

  if (isB2MediaEnabled()) {
    try {
      return NextResponse.json({
        provider: "b2",
        upload_url: presignPutUrl(storagePath, meta.mimeType, 3600),
        storage_path: storagePath,
        method: "PUT",
        headers: { "Content-Type": meta.mimeType },
      });
    } catch {
      return NextResponse.json({ error: "media-upload-error" }, { status: 502 });
    }
  }

  const supabase = await createClient();
  const { data, error } = await supabase.storage.from("course-resources").createSignedUploadUrl(storagePath, { upsert: false });
  if (error || !data?.signedUrl) return NextResponse.json({ error: "media-upload-error" }, { status: 502 });
  return NextResponse.json({
    provider: "supabase",
    upload_url: data.signedUrl,
    storage_path: storagePath,
    method: "PUT",
    headers: { "x-upsert": "false" },
  });
}
