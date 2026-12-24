"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type FormEvent, type ChangeEvent } from "react";
import { changeAccountPasswordAction, saveAccountProfileAction } from "@/app/account/settings/actions";
import { signOutAction } from "@/app/auth/actions";
import { AccountAvatar, removeLocalAccountAvatar, saveLocalAccountAvatar } from "@/components/account-avatar";
import { useLanguage } from "@/components/language-provider";
import { useThemePreference, type ThemePreference } from "@/components/theme-provider";
import { validateAvatarFile } from "@/lib/avatar-upload";

type Locale = "ar" | "en";

/** Batch 26 — real account summary loaded server-side (own records only). */
export type AccountSummary = {
  roles: string[];
  activeEnrollments: number;
  completedEnrollments: number;
  enrollmentsError: boolean;
  certificates: { id: string; certificateNumber: string; courseTitleAr: string; courseTitleEn: string; issuedAt: string }[];
  certificatesError: boolean;
  taughtCourses: number;
  taughtError: boolean;
  managedAcademies: { id: string; nameAr: string; nameEn: string; slug: string }[];
  academiesError: boolean;
  unreadNotifications: number;
  notificationsError: boolean;
};

type Props = { userId: string; displayName: string; email: string; locale: Locale; variant?: "page" | "window"; summary?: AccountSummary };

/**
 * Account settings form. Used as a full page (/account/settings) and —
 * Batch 13 — inside a floating window opened from the avatar menu in
 * the header. In "window" variant the page shell (heading + back link)
 * is skipped because the window carries its own title and close button.
 */
export function AccountSettings({ userId, displayName, email, locale: initialLocale, variant = "page", summary }: Props) {
  const { setLocale } = useLanguage();
  const { preference, setPreference } = useThemePreference();
  const router = useRouter();
  const passwordForm = useRef<HTMLFormElement>(null);
  const [locale, setLocalLocale] = useState<Locale>(initialLocale);
  const [profileMessage, setProfileMessage] = useState("");
  const [passwordMessage, setPasswordMessage] = useState("");
  const [avatarMessage, setAvatarMessage] = useState("");
  const [profilePending, startProfileTransition] = useTransition();
  const [passwordPending, startPasswordTransition] = useTransition();
  const ar = locale === "ar";
  const name = displayName.trim() || email.split("@")[0] || (ar ? "الحساب" : "Account");

  function saveProfile(formData: FormData) {
    setProfileMessage("");
    startProfileTransition(async () => {
      const result = await saveAccountProfileAction(formData);
      if (!result.ok) {
        setProfileMessage(ar ? "تعذر حفظ الإعدادات. راجعي البيانات أو صلاحيات الحساب." : "Settings could not be saved. Check the values or account permissions.");
        return;
      }
      const nextLocale = formData.get("preferred_language") === "en" ? "en" : "ar";
      setLocalLocale(nextLocale);
      setLocale(nextLocale);
      setProfileMessage(nextLocale === "ar" ? "تم حفظ الاسم واللغة." : "Name and language saved.");
      router.refresh();
    });
  }

  function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordMessage("");
    const form = event.currentTarget;
    const formData = new FormData(form);
    startPasswordTransition(async () => {
      const result = await changeAccountPasswordAction(formData);
      if (result.ok) {
        passwordForm.current?.reset();
        setPasswordMessage(ar ? "تم تحديث كلمة المرور." : "Password updated.");
      } else {
        setPasswordMessage(ar ? "تعذر تحديث كلمة المرور. تأكدي من تطابق الحقلين وأنها لا تقل عن 8 أحرف." : "Password was not changed. Confirm both fields match and contain at least 8 characters.");
      }
    });
  }

  function uploadAvatar(event: ChangeEvent<HTMLInputElement>) {
    setAvatarMessage("");
    const file = event.target.files?.[0];
    if (!file) return;
    // Shared rule with the avatar menu (lib/avatar-upload): PNG/JPEG/WebP, max 250 KB.
    const error = validateAvatarFile(file);
    if (error) {
      setAvatarMessage(error === "too-large"
        ? (ar ? "الصورة أكبر من 250 كيلوبايت." : "The image is larger than 250 KB.")
        : (ar ? "اختاري PNG أو JPEG أو WebP." : "Choose a PNG, JPEG, or WebP image."));
      event.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        setAvatarMessage(ar ? "تعذرت قراءة الصورة." : "The image could not be read.");
        return;
      }
      try {
        saveLocalAccountAvatar(userId, reader.result);
        setAvatarMessage(ar ? "حُفظت الصورة على هذا الجهاز فقط." : "Photo saved on this device only.");
      } catch {
        setAvatarMessage(ar ? "تعذر حفظ الصورة في مساحة المتصفح." : "The browser could not store this photo.");
      }
    };
    reader.onerror = () => setAvatarMessage(ar ? "تعذرت قراءة الصورة." : "The image could not be read.");
    reader.readAsDataURL(file);
  }

  function clearAvatar() {
    try {
      removeLocalAccountAvatar(userId);
      setAvatarMessage(ar ? "أُزيلت الصورة من هذا الجهاز." : "Photo removed from this device.");
    } catch {
      setAvatarMessage(ar ? "تعذر إزالة الصورة." : "The photo could not be removed.");
    }
  }

  const themeLabel = (value: ThemePreference) => value === "light" ? (ar ? "نهاري" : "Light") : (ar ? "ليلي" : "Dark");

  const body = <>
      <section className="account-settings-card" aria-labelledby="profile-settings-title">
        <div className="account-settings-section-heading"><div><span className="section-kicker">01</span><h2 id="profile-settings-title">{ar ? "الملف الشخصي" : "Profile"}</h2></div></div>
        <div className="account-avatar-row"><AccountAvatar userId={userId} name={name} className="account-settings-avatar" /><div><strong>{name}</strong><span dir="ltr">{email}</span><small>{ar ? "الصور محلية على هذا المتصفح فقط؛ لا تُرفع إلى Supabase ولا تتزامن بين الأجهزة." : "Photos stay in this browser only; they are not uploaded to Supabase or synced between devices."}</small></div></div>
        <label className="account-upload-control">{ar ? "اختيار صورة شخصية" : "Choose a profile photo"}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={uploadAvatar} /></label>
        <button type="button" className="button button-secondary button-small account-clear-avatar" onClick={clearAvatar}>{ar ? "إزالة الصورة" : "Remove photo"}</button>
        {avatarMessage && <p className="account-feedback" role="status">{avatarMessage}</p>}
        <form action={saveProfile} className="account-settings-form">
          <label className="form-field"><span>{ar ? "الاسم الظاهر" : "Display name"}</span><input name="display_name" defaultValue={displayName} minLength={2} maxLength={80} autoComplete="name" required /></label>
          <label className="form-field"><span>{ar ? "لغة الواجهة" : "Interface language"}</span><select name="preferred_language" value={locale} onChange={(event) => setLocalLocale(event.target.value as Locale)}><option value="ar">العربية</option><option value="en">English</option></select></label>
          <div className="account-settings-actions"><button className="button button-primary" type="submit" disabled={profilePending}>{profilePending ? (ar ? "جارٍ الحفظ…" : "Saving…") : (ar ? "حفظ الملف" : "Save profile")}</button></div>
        </form>
        {profileMessage && <p className="account-feedback" role="status">{profileMessage}</p>}
      </section>

      <section className="account-settings-card" aria-labelledby="appearance-settings-title">
        <div className="account-settings-section-heading"><div><span className="section-kicker">02</span><h2 id="appearance-settings-title">{ar ? "المظهر" : "Appearance"}</h2></div></div>
        <label className="form-field account-theme-field"><span>{ar ? "نمط العرض" : "Color theme"}</span><select value={preference} onChange={(event) => setPreference(event.target.value as ThemePreference)}><option value="light">{themeLabel("light")}</option><option value="dark">{themeLabel("dark")}</option></select></label>
        <p className="account-settings-note">{ar ? "يبدأ الموقع دائمًا بالوضع النهاري؛ اختيارك هنا يطبَّق على هذه الزيارة فقط." : "The site always starts in light mode; your choice here applies to this visit only."}</p>
      </section>

      <section className="account-settings-card" aria-labelledby="password-settings-title">
        <div className="account-settings-section-heading"><div><span className="section-kicker">03</span><h2 id="password-settings-title">{ar ? "أمان كلمة المرور" : "Password security"}</h2></div></div>
        <p className="account-settings-note">{ar ? "تُدار كلمة المرور عبر Supabase Auth ولا تُحفظ في ملفك الشخصي." : "Your password is managed by Supabase Auth and is never stored in your profile."}</p>
        <form ref={passwordForm} className="account-settings-form" onSubmit={changePassword}>
          <label className="form-field"><span>{ar ? "كلمة المرور الجديدة" : "New password"}</span><input name="new_password" type="password" minLength={8} maxLength={128} autoComplete="new-password" required /></label>
          <label className="form-field"><span>{ar ? "تأكيد كلمة المرور الجديدة" : "Confirm new password"}</span><input name="confirm_password" type="password" minLength={8} maxLength={128} autoComplete="new-password" required /></label>
          <div className="account-settings-actions"><button className="button button-primary" type="submit" disabled={passwordPending}>{passwordPending ? (ar ? "جارٍ التحديث…" : "Updating…") : (ar ? "تغيير كلمة المرور" : "Change password")}</button></div>
        </form>
        {passwordMessage && <p className="account-feedback" role="status">{passwordMessage}</p>}
      </section>
    </>;

  if (variant === "window") {
    return <div className="account-settings-window" dir={ar ? "rtl" : "ltr"}>{body}</div>;
  }

  // Batch 26 account hero: identity, role badges, real summary numbers,
  // certificates, role quick links and logout. Every number/link comes
  // from the server-loaded summary or an existing route; failed reads
  // show "—" / unavailable, never a fabricated zero.
  const roleBadges: { key: string; label: string; href: string }[] = [];
  if (summary?.roles.includes("admin")) roleBadges.push({ key: "admin", label: ar ? "مسؤول المنصة" : "Platform admin", href: "/admin/control" });
  if (summary?.roles.includes("teacher")) roleBadges.push({ key: "teacher", label: ar ? "مدرّس" : "Instructor", href: "/dashboard/instructor" });
  if (summary?.roles.includes("student")) roleBadges.push({ key: "student", label: ar ? "طالب" : "Student", href: "/dashboard" });
  if (summary && summary.managedAcademies.length > 0) roleBadges.push({ key: "manager", label: ar ? "مدير أكاديمية" : "Academy manager", href: "/dashboard/academy-manager" });
  const statValue = (value: number, error: boolean) => (error ? "—" : value);
  const quickLinks: { href: string; label: string }[] = [
    { href: "/dashboard", label: ar ? "لوحتي" : "My dashboard" },
    ...(summary?.roles.includes("teacher") ? [{ href: "/dashboard/instructor", label: ar ? "لوحة المدرّس" : "Instructor dashboard" }] : []),
    ...(summary && summary.managedAcademies.length > 0 ? [{ href: "/dashboard/academy-manager", label: ar ? "إدارة الأكاديمية" : "Academy management" }] : []),
    ...(summary?.roles.includes("admin") ? [{ href: "/admin/control", label: ar ? "لوحة التحكم الكاملة" : "Complete control hub" }] : []),
    { href: "/dashboard/messages", label: ar ? "الرسائل" : "Messages" },
    { href: "/dashboard/notifications", label: ar ? "الإشعارات" : "Notifications" },
    { href: "/catalog", label: ar ? "تصفح الدورات" : "Browse courses" }
  ];

  return <main className="account-settings-page" dir={ar ? "rtl" : "ltr"}>
    <div className="account-settings-shell">
      <section className="b26-account-hero" aria-labelledby="b26-account-name">
        <div className="b26-account-identity">
          <AccountAvatar userId={userId} name={name} className="b26-account-avatar" />
          <div>
            <span className="section-kicker">{ar ? "حسابك" : "YOUR ACCOUNT"}</span>
            <h1 id="b26-account-name">{name}</h1>
            <p dir="ltr">{email}</p>
            {roleBadges.length > 0 && (
              <div className="b26-role-badges">
                {roleBadges.map((badge) => (
                  <Link key={badge.key} href={badge.href} className={`b26-role-badge b26-role-${badge.key}`}>{badge.label}</Link>
                ))}
              </div>
            )}
          </div>
        </div>
        {summary && (
          <div className="b26-account-stats">
            <Link href="/dashboard" className="b26-account-stat">
              <strong>{statValue(summary.activeEnrollments, summary.enrollmentsError)}</strong>
              <small>{ar ? "دورات جارية" : "Active courses"}</small>
            </Link>
            <Link href="/dashboard" className="b26-account-stat">
              <strong>{summary.enrollmentsError ? "—" : <><span className="b26-check" aria-hidden="true">✓</span> {summary.completedEnrollments}</>}</strong>
              <small>{ar ? "دورات مكتملة" : "Completed courses"}</small>
            </Link>
            <a href="#b26-certificates" className="b26-account-stat">
              <strong>{statValue(summary.certificates.length, summary.certificatesError)}</strong>
              <small>{ar ? "شهادات صادرة" : "Certificates issued"}</small>
            </a>
            {(summary.roles.includes("teacher") || summary.roles.includes("admin")) && (
              <Link href="/dashboard/instructor" className="b26-account-stat">
                <strong>{statValue(summary.taughtCourses, summary.taughtError)}</strong>
                <small>{ar ? "دورات أدرّسها" : "Courses I teach"}</small>
              </Link>
            )}
            <Link href="/dashboard/notifications" className="b26-account-stat">
              <strong>{statValue(summary.unreadNotifications, summary.notificationsError)}</strong>
              <small>{ar ? "إشعارات غير مقروءة" : "Unread notifications"}</small>
            </Link>
          </div>
        )}
        <nav className="b26-account-links" aria-label={ar ? "روابط الحساب السريعة" : "Account quick links"}>
          {quickLinks.map((link) => <Link key={link.href + link.label} href={link.href}>{link.label}</Link>)}
        </nav>
      </section>

      {summary && summary.managedAcademies.length > 0 && (
        <section className="account-settings-card" aria-labelledby="b26-academies-title">
          <div className="account-settings-section-heading"><div><h2 id="b26-academies-title">{ar ? "أكاديميات أديرها" : "Academies I manage"}</h2></div>
            <Link className="button button-secondary button-small" href="/dashboard/academy-manager">{ar ? "فتح إدارة الأكاديمية" : "Open academy management"}</Link>
          </div>
          <ul className="b26-simple-list">
            {summary.managedAcademies.map((academy) => (
              <li key={academy.id}>
                {academy.slug
                  ? <Link href={`/academies/${academy.slug}`}>{ar ? academy.nameAr || academy.nameEn : academy.nameEn || academy.nameAr}</Link>
                  : <span>{ar ? academy.nameAr || academy.nameEn : academy.nameEn || academy.nameAr}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {summary && (
        <section className="account-settings-card" id="b26-certificates" aria-labelledby="b26-certificates-title">
          <div className="account-settings-section-heading"><div><h2 id="b26-certificates-title">{ar ? "شهاداتي" : "My certificates"}</h2></div>
            <Link className="button button-secondary button-small" href="/certificates/verify">{ar ? "التحقق من شهادة" : "Verify a certificate"}</Link>
          </div>
          {summary.certificatesError ? (
            <p className="account-settings-note" role="alert">{ar ? "تعذر تحميل الشهادات الآن؛ لم تُستبدل ببيانات تجريبية." : "Certificates could not be loaded right now; no sample data is shown instead."}</p>
          ) : summary.certificates.length === 0 ? (
            <p className="account-settings-note">{ar ? "لم تصدر لك شهادات بعد. أكمل دورة واجتز امتحاناتها لتصدر شهادتك هنا." : "No certificates issued yet. Complete a course and pass its exams to earn one here."} <Link href="/catalog">{ar ? "تصفح الدورات" : "Browse courses"}</Link></p>
          ) : (
            <ul className="b26-cert-list">
              {summary.certificates.map((certificate) => (
                <li key={certificate.id}>
                  <Link href={`/certificates/${certificate.id}`} className="b26-cert-row">
                    <span className="b26-check" aria-hidden="true">✓</span>
                    <span>
                      <strong>{ar ? certificate.courseTitleAr || certificate.courseTitleEn : certificate.courseTitleEn || certificate.courseTitleAr}</strong>
                      <small dir="ltr">{certificate.certificateNumber} · {new Intl.DateTimeFormat(ar ? "ar" : "en", { year: "numeric", month: "short", day: "numeric" }).format(new Date(certificate.issuedAt))}</small>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <div className="account-settings-heading b26-settings-heading">
        <div><h2>{ar ? "إعدادات الحساب" : "Account settings"}</h2><p>{ar ? "تحكّمي في بيانات الملف والمظهر وأمان الدخول." : "Manage your profile, appearance, and sign-in security."}</p></div>
      </div>
      {body}

      <section className="account-settings-card b26-logout-card" aria-labelledby="b26-logout-title">
        <div>
          <h2 id="b26-logout-title">{ar ? "تسجيل الخروج" : "Sign out"}</h2>
          <p className="account-settings-note">{ar ? "إنهاء جلسة هذا الجهاز فقط؛ بياناتك ودوراتك وشهاداتك محفوظة في حسابك." : "Ends this device's session only; your data, courses and certificates stay in your account."}</p>
        </div>
        <form action={signOutAction}>
          <button type="submit" className="button button-danger">{ar ? "تسجيل الخروج" : "Sign out"}</button>
        </form>
      </section>
    </div>
  </main>;
}
