"use client";

import Link from "next/link";
import { signInAction, signUpAction } from "@/app/auth/actions";
import { useLanguage } from "@/components/language-provider";

type AuthFormProps = {
  mode: "login" | "signup";
  result?: string;
  next?: string;
};

export function AuthForm({ mode, result = "", next = "/dashboard" }: AuthFormProps) {
  const { locale } = useLanguage();
  const ar = locale === "ar";
  const signup = mode === "signup";
  const copy = ar
    ? { name: "الاسم الكامل", email: "البريد الإلكتروني", password: "كلمة المرور (8 أحرف على الأقل)", login: "تسجيل الدخول", signup: "إنشاء حساب طالب", noAccount: "ليس لديك حساب؟", hasAccount: "لديك حساب بالفعل؟", create: "إنشاء حساب", enter: "ادخل إلى حسابك", check: "تم إنشاء الحساب. راجع بريدك لتأكيد العنوان قبل تسجيل الدخول.", invalid: "تحقق من البيانات. يجب أن تكون كلمة المرور 8 أحرف على الأقل.", loginError: "تعذر تسجيل الدخول. تحقق من البريد وكلمة المرور وتأكيد البريد.", signupError: "تعذر إنشاء الحساب. تحقق من البريد وحاول مرة أخرى.", confirmError: "رابط التأكيد غير صالح أو منتهي. أعد التسجيل أو اطلب رابطًا جديدًا.", passwordUpdated: "تم تحديث كلمة المرور. سجّل الدخول بكلمة المرور الجديدة.", forgot: "نسيت كلمة المرور؟", studentNote: "التسجيل العام ينشئ حساب طالب فقط. يعيّن المدير دور المدرس بعد الموافقة." }
    : { name: "Full name", email: "Email address", password: "Password (at least 8 characters)", login: "Sign in", signup: "Create student account", noAccount: "New here?", hasAccount: "Already registered?", create: "Create an account", enter: "Sign in to your account", check: "Your account was created. Check your email to confirm your address before signing in.", invalid: "Check your details. Passwords must be at least 8 characters.", loginError: "Unable to sign in. Check your email, password, and email confirmation.", signupError: "Unable to create the account. Check the email and try again.", confirmError: "The confirmation link is invalid or expired. Sign up again or request a new link.", passwordUpdated: "Your password was updated. Sign in with your new password.", forgot: "Forgot your password?", studentNote: "Public sign-up creates a student account only. An administrator assigns teacher access." };

  let notice = "";
  if (result === "check-email") notice = copy.check;
  else if (result === "password-updated") notice = copy.passwordUpdated;
  else if (result === "invalid") notice = signup ? copy.invalid : copy.loginError;
  else if (result === "signup") notice = copy.signupError;
  else if (result === "confirmation") notice = copy.confirmError;
  else if (result === "unauthorized") notice = ar ? "لا تملك صلاحية الوصول إلى هذه الصفحة." : "You do not have permission to access this page.";

  return (
    <section className="section section-tight">
      <div className="container auth-layout">
        <div className="form-card auth-card">
          <p className="section-kicker">NURSE ACADEMY</p>
          <h1 className="section-title">{signup ? copy.create : copy.enter}</h1>
          {signup && <p className="section-copy">{copy.studentNote}</p>}
          {notice && <p className="form-message" role="status">{notice}</p>}
          <form action={signup ? signUpAction : signInAction} className="auth-form">
            {signup ? (
              <div className="form-field">
                <label htmlFor="display_name">{copy.name}</label>
                <input id="display_name" name="display_name" type="text" autoComplete="name" minLength={2} maxLength={100} required />
              </div>
            ) : null}
            <div className="form-field">
              <label htmlFor="email">{copy.email}</label>
              <input id="email" name="email" type="email" autoComplete="email" maxLength={254} required />
            </div>
            <div className="form-field">
              <label htmlFor="password">{copy.password}</label>
              <input id="password" name="password" type="password" autoComplete={signup ? "new-password" : "current-password"} minLength={8} required />
            </div>
            {signup ? <input type="hidden" name="preferred_language" value={locale} /> : <input type="hidden" name="next" value={next} />}
            <button className="button button-primary auth-submit" type="submit">{signup ? copy.signup : copy.login}</button>
          </form>
          {!signup && <p className="auth-switch"><Link href="/forgot-password">{copy.forgot}</Link></p>}
          <p className="auth-switch">
            {signup ? copy.hasAccount : copy.noAccount} {" "}
            <Link href={signup ? "/login" : "/signup"}>{signup ? copy.login : copy.signup}</Link>
          </p>
        </div>
      </div>
    </section>
  );
}
