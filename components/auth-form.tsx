"use client";

import Link from "next/link";
import { signInAction, signInWithOAuthAction, signUpAction } from "@/app/auth/actions";
import { useLanguage } from "@/components/language-provider";
import { OAUTH_PROVIDER_IDS, oauthProviderBrand, type OAuthProvider } from "@/lib/oauth";
import { BrandMark as SiteBrandMark } from "@/components/brand-mark";

function BrandMark({ provider }: { provider: OAuthProvider }) {
  if (provider === "google") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path fill="#4285F4" d="M23.49 12.27c0-.85-.08-1.66-.22-2.45H12v4.64h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.09 3.56-5.16 3.56-8.81z" />
        <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.94-2.91l-3.87-3c-1.07.72-2.44 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.29v3.1A12 12 0 0 0 12 24z" />
        <path fill="#FBBC05" d="M5.27 14.28A7.2 7.2 0 0 1 4.89 12c0-.79.14-1.56.38-2.28v-3.1H1.29a12 12 0 0 0 0 10.76l3.98-3.1z" />
        <path fill="#EA4335" d="M12 4.76c1.76 0 3.34.61 4.59 1.8l3.44-3.44A11.97 11.97 0 0 0 12 0 12 12 0 0 0 1.29 6.6l3.98 3.1C6.22 6.87 8.87 4.76 12 4.76z" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#F35325" d="M1 1h10.5v10.5H1z" />
      <path fill="#81BC06" d="M12.5 1H23v10.5H12.5z" />
      <path fill="#05A6F0" d="M1 12.5h10.5V23H1z" />
      <path fill="#FFBA08" d="M12.5 12.5H23V23H12.5z" />
    </svg>
  );
}

type AuthFormProps = {
  mode: "login" | "signup";
  result?: string;
  next?: string;
  /** Batch 13: from the avatar menu's "switch account" — force the provider's account chooser. */
  forceAccountChooser?: boolean;
};

export function AuthForm({ mode, result = "", next = "/dashboard", forceAccountChooser = false }: AuthFormProps) {
  const { locale } = useLanguage();
  const ar = locale === "ar";
  const signup = mode === "signup";
  const copy = ar
    ? { name: "الاسم الكامل", email: "البريد الإلكتروني", password: "كلمة المرور (8 أحرف على الأقل)", login: "تسجيل الدخول", signup: "إنشاء حساب طالب", noAccount: "ليس لديك حساب؟", hasAccount: "لديك حساب بالفعل؟", create: "إنشاء حساب", enter: "ادخل إلى حسابك", check: "تم إنشاء الحساب. راجع بريدك لتأكيد العنوان قبل تسجيل الدخول.", invalid: "تحقق من البيانات. يجب أن تكون كلمة المرور 8 أحرف على الأقل.", loginError: "تعذر تسجيل الدخول. تحقق من البريد وكلمة المرور وتأكيد البريد.", signupError: "تعذر إنشاء الحساب. تحقق من البريد وحاول مرة أخرى.", confirmError: "رابط التأكيد غير صالح أو منتهي. أعد التسجيل أو اطلب رابطًا جديدًا.", passwordUpdated: "تم تحديث كلمة المرور. سجّل الدخول بكلمة المرور الجديدة.", forgot: "نسيت كلمة المرور؟", studentNote: "التسجيل العام ينشئ حساب طالب فقط. يعيّن المدير دور المدرس بعد الموافقة.", continueWith: "المتابعة عبر", or: "أو", oauthError: "تسجيل الدخول عبر هذا المزود غير متاح حالياً. جرّب طريقة أخرى." }
    : { name: "Full name", email: "Email address", password: "Password (at least 8 characters)", login: "Sign in", signup: "Create student account", noAccount: "New here?", hasAccount: "Already registered?", create: "Create an account", enter: "Sign in to your account", check: "Your account was created. Check your email to confirm your address before signing in.", invalid: "Check your details. Passwords must be at least 8 characters.", loginError: "Unable to sign in. Check your email, password, and email confirmation.", signupError: "Unable to create the account. Check the email and try again.", confirmError: "The confirmation link is invalid or expired. Sign up again or request a new link.", passwordUpdated: "Your password was updated. Sign in with your new password.", forgot: "Forgot your password?", studentNote: "Public sign-up creates a student account only. An administrator assigns teacher access.", continueWith: "Continue with", or: "or", oauthError: "This sign-in provider is not available right now. Try another method." };

  let notice = "";
  if (result === "check-email") notice = copy.check;
  else if (result === "password-updated") notice = copy.passwordUpdated;
  else if (result === "oauth") notice = copy.oauthError;
  else if (result === "invalid") notice = signup ? copy.invalid : copy.loginError;
  else if (result === "signup") notice = copy.signupError;
  else if (result === "confirmation") notice = copy.confirmError;
  else if (result === "unauthorized") notice = ar ? "لا تملك صلاحية الوصول إلى هذه الصفحة." : "You do not have permission to access this page.";

  return (
    <section className="section section-tight">
      <div className="container auth-layout auth-split">
        <aside className="auth-brand-panel" aria-hidden="true">
          <SiteBrandMark />
          <h2>{ar ? "✦ تعلّم التمريض مجانًا، خطوة بخطوة" : "✦ Learn nursing free, step by step"}</h2>
          <ul className="auth-benefits">
            <li><span>✓</span>{ar ? "دورات منشورة بفيديو وقوائم مهارات وامتحانات" : "Published courses with video, checklists, and exams"}</li>
            <li><span>✓</span>{ar ? "شهادة قابلة للتحقق عند الاجتياز والإكمال" : "A verifiable certificate on passing and completing"}</li>
            <li><span>✓</span>{ar ? "من الهاتف أو الكمبيوتر — ويُثبَّت كتطبيق" : "Phone or computer — installable as an app"}</li>
            <li><span>✓</span>{ar ? "مجاني بالكامل، بدون مدفوعات" : "Completely free, no payments"}</li>
          </ul>
        </aside>
        <div className="form-card auth-card">
          <p className="section-kicker">NURSE ACADEMY</p>
          <h1 className="section-title">{signup ? copy.create : copy.enter}</h1>
          {signup && <p className="section-copy">{copy.studentNote}</p>}
          {notice && <p className="form-message" role="status">{notice}</p>}
          {forceAccountChooser && <p className="form-message" role="status">{ar ? "اختر حسابًا آخر لتسجيل الدخول — لن يتم الدخول تلقائيًا بالحساب السابق." : "Choose a different account to sign in — the previous account will not be used automatically."}</p>}
          <div className="oauth-buttons">
            {OAUTH_PROVIDER_IDS.map((provider) => (
              <form key={provider} action={signInWithOAuthAction}>
                <input type="hidden" name="provider" value={provider} />
                <input type="hidden" name="mode" value={signup ? "signup" : "login"} />
                <input type="hidden" name="next" value={next} />
                {forceAccountChooser && <input type="hidden" name="prompt" value="select_account" />}
                <button className="oauth-button" type="submit">
                  <BrandMark provider={provider} />
                  <span>{copy.continueWith} {oauthProviderBrand(provider)}</span>
                </button>
              </form>
            ))}
          </div>
          <p className="auth-divider" aria-hidden="true"><span>{copy.or}</span></p>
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
