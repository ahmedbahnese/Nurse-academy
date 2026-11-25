import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = {
  title: "مركز المساعدة | Nurse Academy",
  robots: { index: false, follow: false }
};

export default async function StudentSupportPage() {
  const user = await requireUser();
  const ar = user.preferredLanguage !== "en";
  return <div className="student-support-page" dir={ar ? "rtl" : "ltr"}>
      <Link href="/dashboard" className="student-support-back">{ar ? "← العودة إلى لوحة الحساب" : "← Back to account dashboard"}</Link>
    <div className="student-support-page-card">
      <span className="student-support-page-icon" aria-hidden="true">?</span>
      <span className="student-overline">{ar ? "مركز المساعدة" : "HELP CENTER"}</span>
      <h1>{ar ? "كيف يمكننا مساعدتك؟" : "How can we help?"}</h1>
      <p>{ar ? "استكشف كتالوج الدورات المنشورة، وراجع بيانات حسابك المتاحة حسب دورك وصلاحياتك. لمساعدة الحساب، تواصل مع مدير المنصة عبر قناة الدعم المعتمدة لديك." : "Browse published courses and review the account data available for your role and permissions. For account assistance, contact the platform administrator through your approved support channel."}</p>
      <div className="student-support-links"><Link href="/catalog" className="student-primary-button">{ar ? "استكشاف الدورات" : "Browse courses"}</Link><Link href="/dashboard#student-profile" className="student-outline-button">{ar ? "إعدادات الملف الشخصي" : "Profile settings"}</Link></div>
      <section><h2>{ar ? "البيانات والخصوصية" : "Records and privacy"}</h2><p>{ar ? "تعرض اللوحات بيانات الحساب الموثق التي تسمح بها الصلاحيات الحالية فقط. لا تظهر دورات أو شهادات أو إشعارات ما لم تكن موجودة فعليًا ومتاحة لحسابك." : "Dashboards show only authenticated account records allowed by current permissions. Courses, certificates, and notifications appear only when they actually exist and are available to your account."}</p></section>
    </div>
  </div>;
}
