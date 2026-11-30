import type { Metadata } from "next";
import Link from "next/link";
import { updatePasswordAfterResetAction } from "@/app/auth/actions";
import { getCurrentUser } from "@/lib/auth";
import { createPrivateMetadata } from "@/lib/seo";

export const metadata: Metadata = createPrivateMetadata({
  title: "تعيين كلمة مرور جديدة",
  description: "عيّن كلمة مرور جديدة لحسابك في Nurse Academy بعد فتح رابط الاستعادة.",
  path: "/auth/reset-password"
});

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const user = await getCurrentUser();
  const params = await searchParams;

  if (!user) {
    return (
      <section className="section section-tight">
        <div className="container auth-layout">
          <div className="form-card auth-card">
            <p className="section-kicker">NURSE ACADEMY</p>
            <h1 className="section-title">رابط الاستعادة غير صالح</h1>
            <p className="section-copy">رابط إعادة تعيين كلمة المرور غير صالح أو منتهي. اطلب رابطًا جديدًا من صفحة استعادة كلمة المرور.</p>
            <p className="section-copy" dir="ltr">This password reset link is invalid or expired. Request a new one from the forgot-password page.</p>
            <p className="auth-switch">
              <Link href="/forgot-password">طلب رابط جديد</Link>
            </p>
          </div>
        </div>
      </section>
    );
  }

  const notice =
    params.error === "invalid"
      ? "تأكد من تطابق الحقلين وأن كلمة المرور لا تقل عن 8 أحرف."
      : params.error === "update"
        ? "تعذر تحديث كلمة المرور. اطلب رابطًا جديدًا وحاول مرة أخرى."
        : "";

  return (
    <section className="section section-tight">
      <div className="container auth-layout">
        <div className="form-card auth-card">
          <p className="section-kicker">NURSE ACADEMY</p>
          <h1 className="section-title">تعيين كلمة مرور جديدة</h1>
          <p className="section-copy">أدخل كلمة المرور الجديدة لحسابك ({user.email}).</p>
          {notice && <p className="form-message" role="status">{notice}</p>}
          <form action={updatePasswordAfterResetAction} className="auth-form">
            <div className="form-field">
              <label htmlFor="new_password">كلمة المرور الجديدة (8 أحرف على الأقل)</label>
              <input id="new_password" name="new_password" type="password" autoComplete="new-password" minLength={8} maxLength={128} required />
            </div>
            <div className="form-field">
              <label htmlFor="confirm_password">تأكيد كلمة المرور الجديدة</label>
              <input id="confirm_password" name="confirm_password" type="password" autoComplete="new-password" minLength={8} maxLength={128} required />
            </div>
            <button className="button button-primary auth-submit" type="submit">حفظ كلمة المرور الجديدة</button>
          </form>
        </div>
      </div>
    </section>
  );
}
