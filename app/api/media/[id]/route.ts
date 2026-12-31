import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { isB2MediaEnabled, presignGetUrl } from "@/lib/b2-storage";
import { getFreeTierConfig } from "@/lib/free-tier";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * Signed-URL delivery for a media asset. Admin-only: verifies the caller is
 * an admin, loads the media_assets row, then redirects (302) to a 1-hour
 * signed URL from the private `course-resources` bucket. The bucket object
 * itself is never public; the signed URL expires and cannot be reused later.
 *
 * Mirrors app/api/resources/[id]/route.ts (lesson-resource delivery),
 * including Batch 31B: with B2_MEDIA_ENABLED=1 (flipped only after the
 * migration script verifies the B2 copy) the redirect goes to a presigned
 * B2 GET for the same storage_path; otherwise Supabase, as before.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const freeTier = getFreeTierConfig();
  if (freeTier.mediaDeliveryDisabled) return new NextResponse("Media paused", { status: 503 });
  const ttl = freeTier.signedUrlTtlSeconds;
  const user = await requireUser();
  if (!user.roles.includes("admin")) return new NextResponse("Forbidden", { status: 403 });
  const { id } = await params;
  const supabase = await createClient();
  const { data: asset } = await supabase.from("media_assets").select("id,storage_path").eq("id", id).maybeSingle();
  if (!asset?.storage_path) return new NextResponse("Not found", { status: 404 });
  if (isB2MediaEnabled()) {
    try {
      return NextResponse.redirect(presignGetUrl(asset.storage_path, ttl), 302);
    } catch {
      // Presign is local crypto; on any failure fall through to Supabase
      // rather than breaking admin media delivery.
    }
  }
  const { data: signed, error } = await supabase.storage.from("course-resources").createSignedUrl(asset.storage_path, ttl);
  if (error || !signed?.signedUrl) return new NextResponse("Media unavailable", { status: 404 });
  return NextResponse.redirect(signed.signedUrl, 302);
}
