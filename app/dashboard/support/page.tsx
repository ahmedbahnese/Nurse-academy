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
    <Link href="/dashboard" className="student-support-back">{ar ? "← العودة إلى لوحة الطالب" : "← Back to student dashboard"}</Link>
    <div className="student-support-page-card">
      <span className="student-support-page-icon" aria-hidden="true">?</span>
      <span className="student-overline">{ar ? "مركز المساعدة" : "HELP CENTER"}</span>
      <h1>{ar ? "كيف يمكننا مساعدتك؟" : "How can we help?"}</h1>
      <p>{ar ? "يمكنك استكشاف كتالوج الدورات المنشورة، ومراجعة تسجيلاتك وتقدمك من لوحة الطالب. إذا احتجت مساعدة بشأن الحساب، تواصل مع مدير المنصة من قناة الدعم المعتمدة لديك." : "Browse published courses and review your enrollments and learning progress from your student dashboard. For account assistance, contact the platform administrator through your approved support channel."}</p>
      <div className="student-support-links"><Link href="/catalog" className="student-primary-button">{ar ? "استكشاف الدورات" : "Browse courses"}</Link><Link href="/dashboard#student-profile" className="student-outline-button">{ar ? "إعدادات الملف الشخصي" : "Profile settings"}</Link></div>
      <section><h2>{ar ? "البيانات والخصوصية" : "Records and privacy"}</h2><p>{ar ? "تعرض لوحة الطالب بيانات حسابك المسجل فقط. لا تظهر دورات أو شهادات أو إشعارات ما لم تكن موجودة فعليًا في المنصة." : "Your dashboard shows records associated with your signed-in account. Courses, certificates, and notifications are shown only when those records actually exist in the platform."}</p></section>
    </div>
  </div>;
}
