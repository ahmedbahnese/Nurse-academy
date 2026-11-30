import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requestPasswordResetAction } from "@/app/auth/actions";
import { getCurrentUser } from "@/lib/auth";
import { createPrivateMetadata } from "@/lib/seo";

export const metadata: Metadata = createPrivateMetadata({
  title: "استعادة كلمة المرور",
  description: "اطلب رابطًا لإعادة تعيين كلمة المرور الخاصة بحسابك في Nurse Academy.",
  path: "/forgot-password"
});

export default async function ForgotPasswordPage({ searchParams }: { searchParams: Promise<{ status?: string; error?: string }> }) {
  const user = await getCurrentUser();
  if (user) redirect("/dashboard");
  const params = await searchParams;
  const notice =
    params.status === "sent"
      ? "إذا كان البريد مسجلًا لدينا، ستصلك رسالة تحتوي على رابط لإعادة تعيين كلمة المرور. تحقق من بريدك (ومجلد الرسائل غير المرغوبة)."
      : params.error === "invalid"
        ? "أدخل بريدًا إلكترونيًا صحيحًا."
        : "";

  return (
    <section className="section section-tight">
      <div className="container auth-layout">
        <div className="form-card auth-card">
          <p className="section-kicker">NURSE ACADEMY</p>
          <h1 className="section-title">استعادة كلمة المرور</h1>
          <p className="section-copy">أدخل بريدك الإلكتروني وسنرسل لك رابطًا لإعادة تعيين كلمة المرور.</p>
          <p className="section-copy" dir="ltr">Enter your email and we will send you a password reset link.</p>
          {notice && <p className="form-message" role="status">{notice}</p>}
          <form action={requestPasswordResetAction} className="auth-form">
            <div className="form-field">
              <label htmlFor="email">البريد الإلكتروني</label>
              <input id="email" name="email" type="email" autoComplete="email" maxLength={254} required />
            </div>
            <button className="button button-primary auth-submit" type="submit">إرسال رابط الاستعادة</button>
          </form>
          <p className="auth-switch">
            تذكرت كلمة المرور؟ {" "}
            <Link href="/login">تسجيل الدخول</Link>
          </p>
        </div>
      </div>
    </section>
  );
}
