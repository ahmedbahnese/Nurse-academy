import { NextResponse } from "next/server";
import { getStudentId } from "@/lib/auth";
import { isB2MediaEnabled, presignGetUrl } from "@/lib/b2-storage";
import { getFreeTierConfig } from "@/lib/free-tier";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * Signed redirect for a lesson resource (video / checklist image /
 * PDF). Every media load on a lesson hits this route, so its wave
 * count is felt directly as "video takes forever to start".
 *
 * Batch 26 waves (was 6: claims → profile+roles, resource in parallel
 * with auth, then lesson → section → course → enrollment∥signed):
 *   1. student gate (claims) ∥ resource lookup
 *   2. roles ∥ lesson ∥ signed-URL generation (speculative — the URL
 *      is only RETURNED after every check below passes, never leaked
 *      to a non-enrolled student)
 *   3. section
 *   4. course-published ∥ enrollment (enrollment keys off
 *      section.course_id, so it no longer waits for the course row)
 * The profile row is no longer fetched at all (getStudentId).
 * Gates unchanged: signed-in student, published lesson, published
 * course, active/completed enrollment. Guests/non-students now get a
 * plain 403 instead of a redirect to /login (a video element cannot
 * follow that redirect usefully anyway).
 *
 * Batch 31B (B2): when B2_MEDIA_ENABLED=1 (and B2_* configured) the
 * signed URL is a locally-presigned B2 GET for the SAME storage_path —
 * no extra HEAD round-trip on this hot path. The flag is only flipped
 * after scripts/migrate-media-to-b2.mjs copies + verifies every object,
 * so a presigned URL is never issued for a missing object; unset (the
 * default) keeps the Supabase signed URL exactly as before. Either way
 * the URL is only returned after every gate below passes.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const freeTier = getFreeTierConfig();
  // Emergency egress brake (Batch 36): stops NEW signed URLs only.
  if (freeTier.mediaDeliveryDisabled) return new NextResponse("Media paused", { status: 503 });
  const ttl = freeTier.signedUrlTtlSeconds;
  const { id } = await params;
  const supabase = await createClient();
  // Started, not awaited: claims run in wave 1 next to the resource
  // lookup, the roles query lands in wave 2 with the lesson/signed
  // work. The catch keeps an early 404 return from ever surfacing an
  // unhandled rejection; a failed gate reads as "not a student".
  const studentIdPromise = getStudentId().catch(() => null);
  const { data: resource } = await supabase
    .from("lesson_resources")
    .select("id,storage_path,lesson_id")
    .eq("id", id)
    .maybeSingle();
  if (!resource?.storage_path) {
    // Auth answer first: a guest must not learn whether the id exists.
    const studentId = await studentIdPromise;
    return new NextResponse(studentId ? "Not found" : "Forbidden", { status: studentId ? 404 : 403 });
  }

  // B2 presigning is local crypto (no network), so it costs no wave;
  // a presign failure falls back to the Supabase signed URL rather than
  // breaking playback.
  const signedPromise: Promise<{ signedUrl: string | null }> = isB2MediaEnabled()
    ? Promise.resolve()
        .then(() => ({ signedUrl: presignGetUrl(resource.storage_path, ttl) }))
        .catch(() => supabase.storage.from("course-resources").createSignedUrl(resource.storage_path, ttl).then(({ data }) => ({ signedUrl: data?.signedUrl ?? null })))
    : supabase.storage.from("course-resources").createSignedUrl(resource.storage_path, ttl).then(({ data }) => ({ signedUrl: data?.signedUrl ?? null }));
  const [studentId, { data: lesson }, signed] = await Promise.all([
    studentIdPromise,
    supabase.from("course_lessons").select("id,section_id,status").eq("id", resource.lesson_id).eq("status", "published").maybeSingle(),
    signedPromise
  ]);
  if (!studentId) return new NextResponse("Forbidden", { status: 403 });
  if (!lesson) return new NextResponse("Not found", { status: 404 });

  const { data: section } = await supabase.from("course_sections").select("id,course_id").eq("id", lesson.section_id).maybeSingle();
  if (!section) return new NextResponse("Not found", { status: 404 });

  const [{ data: course }, { data: enrollment }] = await Promise.all([
    supabase.from("courses").select("id,status").eq("id", section.course_id).eq("status", "published").maybeSingle(),
    supabase.from("course_enrollments").select("id").eq("course_id", section.course_id).eq("student_id", studentId).in("status", ["active", "completed"]).limit(1).maybeSingle()
  ]);
  if (!course) return new NextResponse("Not found", { status: 404 });
  if (!enrollment) return new NextResponse("Forbidden", { status: 403 });
  if (!signed.signedUrl) return new NextResponse("Resource unavailable", { status: 404 });

  const response = NextResponse.redirect(signed.signedUrl, 302);
  // Let the browser reuse this redirect (signed URL lives 3600s; Batch 34: repeat views reuse redirect+media cache) instead
  // of re-running the authorization chain for every range/media load.
  response.headers.set("Cache-Control", `private, max-age=${Math.max(60, ttl - 300)}, stale-while-revalidate=240`);
  return response;
}
