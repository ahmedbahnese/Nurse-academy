import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { createSeoMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = createSeoMetadata({ title: "التحقق من الشهادة", description: "تحقق من صلاحية شهادة Nurse Academy باستخدام الرقم الفريد.", path: "/certificates/verify", index: true });

type PageProps = { searchParams: Promise<{ number?: string }> };

export default async function VerifyCertificatePage({ searchParams }: PageProps) {
  const { number } = await searchParams;
  const certificateNumber = (number ?? "").trim().slice(0, 120);
  let certificate: { certificate_number: string; issued_at: string; revoked_at: string | null; course: { title_ar: string; title_en: string } | null } | null = null;
  let errorMessage = "";
  if (certificateNumber) {
    const supabase = await createClient();
    const result = await supabase.from("certificates").select("certificate_number,issued_at,revoked_at,courses(title_ar,title_en)").eq("certificate_number", certificateNumber).maybeSingle();
    if (result.error) errorMessage = "تعذر التحقق من الشهادة حاليًا.";
    const row = result.data as { certificate_number: string; issued_at: string; revoked_at: string | null; courses: { title_ar: string; title_en: string } | { title_ar: string; title_en: string }[] | null } | null;
    if (row) certificate = { certificate_number: row.certificate_number, issued_at: row.issued_at, revoked_at: row.revoked_at, course: Array.isArray(row.courses) ? row.courses[0] ?? null : row.courses };
  }
  return <main className="section"><div className="container certificate-verify"><span className="eyebrow"><span className="eyebrow-dot" />NURSE ACADEMY</span><h1>التحقق من الشهادة</h1><p>أدخل الرقم الفريد كما يظهر في الشهادة. لا نعرض شهادة ما لم تكن موجودة في قاعدة البيانات.</p><form className="certificate-form" method="get"><label htmlFor="certificate-number">رقم الشهادة</label><div><input id="certificate-number" name="number" defaultValue={certificateNumber} required maxLength={120} placeholder="NA-..." /><button className="button button-primary" type="submit">تحقق</button></div></form>{errorMessage && <div className="platform-state platform-state-error"><p>{errorMessage}</p></div>}{certificateNumber && !errorMessage && !certificate && <div className="platform-state platform-state-error"><h2>لم يتم العثور على شهادة</h2><p>تحقق من الرقم وأعد المحاولة.</p></div>}{certificate && <div className={`certificate-result ${certificate.revoked_at ? "is-revoked" : "is-valid"}`}><strong>{certificate.revoked_at ? "الشهادة ملغاة" : "الشهادة صالحة"}</strong><h2>{certificate.course?.title_ar ?? "دورة غير متاحة"}</h2><p>الرقم: {certificate.certificate_number}</p><p>تاريخ الإصدار: {new Intl.DateTimeFormat("ar").format(new Date(certificate.issued_at))}</p></div>}</div></main>;
}
