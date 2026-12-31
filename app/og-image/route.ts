import { OG_IMAGE_BASE64, OG_IMAGE_SHA256 } from "@/lib/og-image";

/**
 * GET /og-image — serves the optimized 1200x630 OG share PNG embedded in
 * lib/og-image.ts (Batch 33). The binary public/og-image.png cannot be
 * published through push-files (UTF-8 snapshot), so production still had
 * the 169,670-byte original; this route delivers the 57,274-byte
 * optimized bytes through the normal text publish path. Metadata
 * (lib/seo.ts OG_IMAGE_PATH) points here; the old /og-image.png URL keeps
 * working untouched for anything already sharing it.
 *
 * Static + long cache: the bytes only change with a code publish, and
 * the ETag (content hash) makes revalidation exact.
 */
export const dynamic = "force-static";

export function GET(request: Request) {
  const etag = `"${OG_IMAGE_SHA256}"`;
  if (request.headers.get("if-none-match") === etag) {
    return new Response(null, { status: 304, headers: { ETag: etag } });
  }
  const bytes = Buffer.from(OG_IMAGE_BASE64, "base64");
  return new Response(bytes, {
    headers: {
      "Content-Type": "image/png",
      "Content-Length": String(bytes.length),
      "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
      ETag: etag,
    },
  });
}
