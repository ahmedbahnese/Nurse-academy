import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { createPrivateMetadata } from "@/lib/seo";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata = createPrivateMetadata({
  title: "شهادتي | Nurse Academy",
  description: "صفحة شهادة خاصة بصاحبها — غير مفهرسة.",
  path: "/certificates"
});
export default async function CertificatePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const supabase = await createClient();
  const { data: certificate } = await supabase.from("certificates").select("id,certificate_number,issued_at,revoked_at,student_id,courses(title_ar,title_en,slug)").eq("id", id).maybeSingle();
  if (!certificate || (certificate.student_id !== user.id && !user.roles.includes("admin"))) notFound();
  const course = Array.isArray(certificate.courses) ? certificate.courses[0] : certificate.courses;
  return <main className="section certificate-page" dir={user.preferredLanguage === "en" ? "ltr" : "rtl"}><div className="container certificate-shell"><span className="eyebrow"><span className="eyebrow-dot" />NURSE ACADEMY</span><h1>شهادة إتمام</h1><div className={`certificate-result ${certificate.revoked_at ? "is-revoked" : "is-valid"}`}><strong>{certificate.revoked_at ? "الشهادة ملغاة" : "شهادة صالحة"}</strong><h2>{course?.title_ar ?? "دورة Nurse Academy"}</h2><p>رقم الشهادة: {certificate.certificate_number}</p><p>تاريخ الإصدار: {new Intl.DateTimeFormat("ar-EG", { dateStyle: "long" }).format(new Date(certificate.issued_at))}</p></div><div className="certificate-actions"><a className="button button-primary" href={`/api/certificates/${certificate.id}/pdf`}>تنزيل الشهادة PDF</a><Link className="button button-secondary" href={`/certificates/verify?number=${encodeURIComponent(certificate.certificate_number)}`}>صفحة التحقق العامة</Link></div></div></main>;
}
