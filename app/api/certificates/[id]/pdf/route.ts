import { getCurrentUser } from "@/lib/auth";
import { buildCertificatePdf } from "@/lib/certificate-pdf";
import { createClient } from "@/lib/supabase/server";
import { SITE_URL } from "@/lib/seo";

export const dynamic = "force-dynamic";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Auth: owner or admin only. 401 when signed out (getCurrentUser, not
  // requireUser, so this API route returns a status instead of a login
  // redirect); 404 — not 403 — for a signed-in non-owner, so the
  // existence of another user's certificate is not leaked. Same "not
  // found" answer as a missing or revoked certificate, and the same
  // owner-or-admin rule as app/certificates/[id]/page.tsx.
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  const supabase = await createClient();
  const { data: certificate, error } = await supabase.from("certificates").select("id,certificate_number,issued_at,revoked_at,student_id,profiles(display_name,email),courses(title_ar,title_en)").eq("id", id).maybeSingle();
  if (error || !certificate || certificate.revoked_at) return new Response("Certificate not available", { status: 404 });
  if (certificate.student_id !== user.id && !user.roles.includes("admin")) return new Response("Certificate not available", { status: 404 });
  const profile = Array.isArray(certificate.profiles) ? certificate.profiles[0] : certificate.profiles;
  const course = Array.isArray(certificate.courses) ? certificate.courses[0] : certificate.courses;
  const bytes = await buildCertificatePdf({
    certificateNumber: certificate.certificate_number,
    issuedAt: certificate.issued_at,
    recipientName: String(profile?.display_name || profile?.email || "Nurse Academy learner"),
    courseTitleAr: course?.title_ar ?? null,
    courseTitleEn: course?.title_en ?? null,
    verifyUrl: `${SITE_URL}/certificates/verify?number=${encodeURIComponent(certificate.certificate_number)}`,
  });
  return new Response(bytes as unknown as BodyInit, { status: 200, headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${certificate.certificate_number}.pdf"`, "Cache-Control": "private, no-store" } });
}
