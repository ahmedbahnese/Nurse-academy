"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type FormEvent, type ChangeEvent, type ReactNode } from "react";
import { changeAccountPasswordAction, saveAccountProfileAction, updatePreferredLanguageAction } from "@/app/account/settings/actions";
import { signOutAction } from "@/app/auth/actions";
import { AccountAvatar, removeLocalAccountAvatar, saveLocalAccountAvatar } from "@/components/account-avatar";
import { useLanguage } from "@/components/language-provider";
import { useThemePreference } from "@/components/theme-provider";
import { validateAvatarFile } from "@/lib/avatar-upload";
import { settingsTabFromHash, type SettingsTab } from "@/lib/settings-tabs";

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

/* Small inline icons (no icon dependency in this repo), Sahty-style:
   one icon per tab / card heading / preference row. */
function Icon({ path }: { path: string }) {
  return (
    <svg className="b27-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={path} />
    </svg>
  );
}
const ICONS = {
  user: "M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
  shield: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z",
  sliders: "M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6",
  lock: "M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4",
  globe: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z",
  moon: "M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8z",
  bell: "M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0",
  mail: "M4 4h16v16H4zM22 6l-10 7L2 6",
  grid: "M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z",
  logout: "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9",
  save: "M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2zM17 21v-8H7v8M7 3v5h8",
  award: "M12 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM8.5 14L7 22l5-3 5 3-1.5-8",
  back: "M19 12H5M12 19l-7-7 7-7"
};

/**
 * Batch 27 — account settings in Sahty's shape, Nurse Academy lavender:
 * back link, icon-tile header (title + subtitle), a pill tab bar
 * (شخصي / الأمان / التفضيلات) with hash sync, rounded cards with
 * icon headings, preference rows (icon + label + control), a top
 * success/error banner, and a red logout card in Preferences.
 * Used as a full page (/account/settings) and inside the avatar-menu
 * floating window (window variant skips back link + header).
 * Only real controls: Sahty's delete-account / phone / medical fields
 * have no Nurse Academy backend and are omitted, never faked.
 */
export function AccountSettings({ userId, displayName, email, locale: initialLocale, variant = "page", summary }: Props) {
  const { setLocale } = useLanguage();
  const { preference, setPreference } = useThemePreference();
  const router = useRouter();
  const passwordForm = useRef<HTMLFormElement>(null);
  const [locale, setLocalLocale] = useState<Locale>(initialLocale);
  const [tab, setTab] = useState<SettingsTab>("personal");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [profilePending, startProfileTransition] = useTransition();
  const [passwordPending, startPasswordTransition] = useTransition();
  const [languagePending, startLanguageTransition] = useTransition();
  const ar = locale === "ar";
  const name = displayName.trim() || email.split("@")[0] || (ar ? "الحساب" : "Account");
  const dark = preference === "dark";

  useEffect(() => {
    const sync = () => setTab(settingsTabFromHash(window.location.hash));
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);

  function selectTab(next: SettingsTab) {
    setTab(next);
    window.history.replaceState(null, "", `#${next}`);
  }

  function saveProfile(formData: FormData) {
    setMessage(null);
    startProfileTransition(async () => {
      const result = await saveAccountProfileAction(formData);
      setMessage(result.ok
        ? { ok: true, text: ar ? "تم حفظ البيانات الشخصية." : "Personal details saved." }
        : { ok: false, text: ar ? "تعذر حفظ البيانات. راجع الاسم أو صلاحيات الحساب." : "Details could not be saved. Check the name or account permissions." });
      if (result.ok) router.refresh();
    });
  }

  function changeLanguage(next: Locale) {
    if (next === locale || languagePending) return;
    setMessage(null);
    startLanguageTransition(async () => {
      const saved = await updatePreferredLanguageAction(next);
      if (!saved) {
        setMessage({ ok: false, text: ar ? "تعذر حفظ اللغة." : "Language could not be saved." });
        return;
      }
      setLocalLocale(next);
      setLocale(next);
      setMessage({ ok: true, text: next === "ar" ? "تم حفظ اللغة." : "Language saved." });
      router.refresh();
    });
  }

  function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    const formData = new FormData(event.currentTarget);
    startPasswordTransition(async () => {
      const result = await changeAccountPasswordAction(formData);
      if (result.ok) {
        passwordForm.current?.reset();
        setMessage({ ok: true, text: ar ? "تم تحديث كلمة المرور." : "Password updated." });
      } else {
        setMessage({ ok: false, text: ar ? "تعذر تحديث كلمة المرور. تأكد من تطابق الحقلين وأنها لا تقل عن 8 أحرف." : "Password was not changed. Confirm both fields match and contain at least 8 characters." });
      }
    });
  }

  function uploadAvatar(event: ChangeEvent<HTMLInputElement>) {
    setMessage(null);
    const file = event.target.files?.[0];
    if (!file) return;
    const error = validateAvatarFile(file);
    if (error) {
      setMessage({ ok: false, text: error === "too-large"
        ? (ar ? "الصورة أكبر من 250 كيلوبايت." : "The image is larger than 250 KB.")
        : (ar ? "اختر PNG أو JPEG أو WebP." : "Choose a PNG, JPEG, or WebP image.") });
      event.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        setMessage({ ok: false, text: ar ? "تعذرت قراءة الصورة." : "The image could not be read." });
        return;
      }
      try {
        saveLocalAccountAvatar(userId, reader.result);
        setMessage({ ok: true, text: ar ? "حُفظت الصورة على هذا الجهاز فقط." : "Photo saved on this device only." });
      } catch {
        setMessage({ ok: false, text: ar ? "تعذر حفظ الصورة في مساحة المتصفح." : "The browser could not store this photo." });
      }
    };
    reader.onerror = () => setMessage({ ok: false, text: ar ? "تعذرت قراءة الصورة." : "The image could not be read." });
    reader.readAsDataURL(file);
  }

  function clearAvatar() {
    try {
      removeLocalAccountAvatar(userId);
      setMessage({ ok: true, text: ar ? "أُزيلت الصورة من هذا الجهاز." : "Photo removed from this device." });
    } catch {
      setMessage({ ok: false, text: ar ? "تعذر إزالة الصورة." : "The photo could not be removed." });
    }
  }

  const roleBadges: { key: string; label: string; href: string }[] = [];
  if (summary?.roles.includes("admin")) roleBadges.push({ key: "admin", label: ar ? "مسؤول المنصة" : "Platform admin", href: "/admin/control" });
  if (summary?.roles.includes("teacher")) roleBadges.push({ key: "teacher", label: ar ? "مدرّس" : "Instructor", href: "/dashboard/instructor" });
  if (summary?.roles.includes("student")) roleBadges.push({ key: "student", label: ar ? "طالب" : "Student", href: "/dashboard" });
  if (summary && summary.managedAcademies.length > 0) roleBadges.push({ key: "manager", label: ar ? "مدير أكاديمية" : "Academy manager", href: "/dashboard/academy-manager" });
  const statValue = (value: number, error: boolean) => (error ? "—" : value);

  const tabs: { id: SettingsTab; label: string; icon: string }[] = [
    { id: "personal", label: ar ? "شخصي" : "Personal", icon: ICONS.user },
    { id: "security", label: ar ? "الأمان" : "Security", icon: ICONS.shield },
    { id: "preferences", label: ar ? "التفضيلات" : "Preferences", icon: ICONS.sliders }
  ];

  const cardHeading = (icon: string, title: string, id: string): ReactNode => (
    <h2 id={id} className="b27-card-heading"><Icon path={icon} /> {title}</h2>
  );

  const personalTab = (
    <div role="tabpanel" className="b27-tab-panel">
      <form action={saveProfile} className="account-settings-card b27-card" aria-labelledby="b27-personal-title">
        {cardHeading(ICONS.user, ar ? "البيانات الشخصية" : "Personal details", "b27-personal-title")}
        <div className="b27-photo-block">
          <AccountAvatar userId={userId} name={name} className="b27-photo-avatar" />
          <strong>{name}</strong>
          {roleBadges.length > 0 && (
            <div className="b26-role-badges b27-role-badges">
              {roleBadges.map((badge) => (
                <Link key={badge.key} href={badge.href} className={`b26-role-badge b26-role-${badge.key}`}>{badge.label}</Link>
              ))}
            </div>
          )}
          <div className="b27-photo-actions">
            <label className="button button-secondary button-small b27-upload">
              {ar ? "تغيير الصورة" : "Change photo"}
              <input type="file" accept="image/png,image/jpeg,image/webp" onChange={uploadAvatar} />
            </label>
            <button type="button" className="button button-secondary button-small" onClick={clearAvatar}>{ar ? "إزالة الصورة" : "Remove photo"}</button>
          </div>
          <small className="account-settings-note">{ar ? "الصورة محفوظة على هذا الجهاز فقط؛ لا تُرفع ولا تتزامن بين الأجهزة." : "The photo is stored on this device only; it is not uploaded or synced between devices."}</small>
        </div>
        <input type="hidden" name="preferred_language" value={locale} />
        <div className="b27-field-grid">
          <label className="b27-field"><span>{ar ? "الاسم الظاهر" : "Display name"}</span>
            <input name="display_name" defaultValue={displayName} minLength={2} maxLength={80} autoComplete="name" required />
          </label>
          <label className="b27-field"><span>{ar ? "البريد الإلكتروني" : "Email"}</span>
            <input type="email" value={email} dir="ltr" readOnly aria-readonly="true" />
            <small>{ar ? "بريد الدخول لا يتغير من هنا." : "Your sign-in email cannot be changed here."}</small>
          </label>
        </div>
        <button className="button button-primary b27-save" type="submit" disabled={profilePending}>
          <Icon path={ICONS.save} /> {profilePending ? (ar ? "جارٍ الحفظ…" : "Saving…") : (ar ? "حفظ البيانات الشخصية" : "Save personal details")}
        </button>
      </form>

      {summary && (
        <section className="account-settings-card b27-card" aria-labelledby="b27-summary-title">
          {cardHeading(ICONS.grid, ar ? "ملخص حسابي" : "My account summary", "b27-summary-title")}
          <div className="b26-account-stats b27-stats">
            <Link href="/dashboard" className="b26-account-stat">
              <strong>{statValue(summary.activeEnrollments, summary.enrollmentsError)}</strong>
              <small>{ar ? "دورات جارية" : "Active courses"}</small>
            </Link>
            <Link href="/dashboard" className="b26-account-stat">
              <strong>{summary.enrollmentsError ? "—" : <><span className="b26-check" aria-hidden="true">✓</span> {summary.completedEnrollments}</>}</strong>
              <small>{ar ? "دورات مكتملة" : "Completed courses"}</small>
            </Link>
            <a href="#b27-certificates" className="b26-account-stat">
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
        </section>
      )}

      {summary && summary.managedAcademies.length > 0 && (
        <section className="account-settings-card b27-card" aria-labelledby="b27-academies-title">
          {cardHeading(ICONS.grid, ar ? "أكاديميات أديرها" : "Academies I manage", "b27-academies-title")}
          <ul className="b26-simple-list">
            {summary.managedAcademies.map((academy) => (
              <li key={academy.id}>
                {academy.slug
                  ? <Link href={`/academies/${academy.slug}`}>{ar ? academy.nameAr || academy.nameEn : academy.nameEn || academy.nameAr}</Link>
                  : <span>{ar ? academy.nameAr || academy.nameEn : academy.nameEn || academy.nameAr}</span>}
              </li>
            ))}
          </ul>
          <Link className="button button-secondary button-small b27-card-link" href="/dashboard/academy-manager">{ar ? "فتح إدارة الأكاديمية" : "Open academy management"}</Link>
        </section>
      )}

      {summary && (
        <section className="account-settings-card b27-card" id="b27-certificates" aria-labelledby="b27-certificates-title">
          {cardHeading(ICONS.award, ar ? "شهاداتي" : "My certificates", "b27-certificates-title")}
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
          <Link className="button button-secondary button-small b27-card-link" href="/certificates/verify">{ar ? "التحقق من شهادة" : "Verify a certificate"}</Link>
        </section>
      )}
    </div>
  );

  const securityTab = (
    <div role="tabpanel" className="b27-tab-panel">
      <form ref={passwordForm} className="account-settings-card b27-card" aria-labelledby="b27-password-title" onSubmit={changePassword}>
        {cardHeading(ICONS.lock, ar ? "تغيير كلمة المرور" : "Change password", "b27-password-title")}
        <p className="account-settings-note">{ar ? "تُدار كلمة المرور عبر Supabase Auth ولا تُحفظ في ملفك الشخصي. إن كنت تدخل بجوجل، تعيين كلمة مرور هنا يتيح الدخول بالبريد أيضًا." : "Your password is managed by Supabase Auth and is never stored in your profile. If you sign in with Google, setting a password here also enables email sign-in."}</p>
        <label className="b27-field"><span>{ar ? "كلمة المرور الجديدة" : "New password"}</span>
          <input name="new_password" type="password" minLength={8} maxLength={128} autoComplete="new-password" required />
        </label>
        <label className="b27-field"><span>{ar ? "تأكيد كلمة المرور الجديدة" : "Confirm new password"}</span>
          <input name="confirm_password" type="password" minLength={8} maxLength={128} autoComplete="new-password" required />
        </label>
        <button className="button button-primary b27-save" type="submit" disabled={passwordPending}>
          <Icon path={ICONS.lock} /> {passwordPending ? (ar ? "جارٍ التحديث…" : "Updating…") : (ar ? "تغيير كلمة المرور" : "Change password")}
        </button>
      </form>
      <section className="account-settings-card b27-card" aria-labelledby="b27-signin-title">
        {cardHeading(ICONS.shield, ar ? "بيانات الدخول" : "Sign-in details", "b27-signin-title")}
        <div className="b27-pref-row">
          <Icon path={ICONS.mail} />
          <span className="b27-pref-label">{ar ? "البريد الإلكتروني" : "Email"}</span>
          <span className="b27-pref-value" dir="ltr">{email}</span>
        </div>
        {roleBadges.length > 0 && (
          <div className="b27-pref-row">
            <Icon path={ICONS.user} />
            <span className="b27-pref-label">{ar ? "أدواري" : "My roles"}</span>
            <span className="b26-role-badges b27-role-badges">
              {roleBadges.map((badge) => (
                <Link key={badge.key} href={badge.href} className={`b26-role-badge b26-role-${badge.key}`}>{badge.label}</Link>
              ))}
            </span>
          </div>
        )}
      </section>
    </div>
  );

  const dashboardRows: { href: string; label: string }[] = [
    { href: "/dashboard", label: ar ? "لوحتي" : "My dashboard" },
    ...(summary?.roles.includes("teacher") ? [{ href: "/dashboard/instructor", label: ar ? "لوحة المدرّس" : "Instructor dashboard" }] : []),
    ...(summary && summary.managedAcademies.length > 0 ? [{ href: "/dashboard/academy-manager", label: ar ? "إدارة الأكاديمية" : "Academy management" }] : []),
    ...(summary?.roles.includes("admin") ? [{ href: "/admin/control", label: ar ? "لوحة التحكم الكاملة" : "Complete control hub" }] : []),
    { href: "/catalog", label: ar ? "تصفح الدورات" : "Browse courses" }
  ];

  const preferencesTab = (
    <div role="tabpanel" className="b27-tab-panel">
      <section className="account-settings-card b27-card" aria-labelledby="b27-prefs-title">
        {cardHeading(ICONS.sliders, ar ? "التفضيلات" : "Preferences", "b27-prefs-title")}
        <div className="b27-pref-row">
          <Icon path={ICONS.globe} />
          <span className="b27-pref-label">{ar ? "اللغة" : "Language"}</span>
          <span className="b27-segmented" role="group" aria-label={ar ? "اللغة" : "Language"}>
            {([{ code: "ar", label: "العربية" }, { code: "en", label: "English" }] as { code: Locale; label: string }[]).map((option) => (
              <button key={option.code} type="button" disabled={languagePending} aria-pressed={locale === option.code}
                className={locale === option.code ? "b27-segmented-active" : undefined}
                onClick={() => changeLanguage(option.code)}>
                {option.label}{locale === option.code && <span aria-hidden="true"> ✓</span>}
              </button>
            ))}
          </span>
        </div>
        <button type="button" role="switch" aria-checked={dark} className="b27-pref-row b27-switch-row"
          onClick={() => setPreference(dark ? "light" : "dark")}>
          <Icon path={ICONS.moon} />
          <span className="b27-pref-label">{ar ? "الوضع الليلي" : "Dark mode"}</span>
          <span aria-hidden="true" className={`b27-switch${dark ? " b27-switch-on" : ""}`}><span /></span>
        </button>
        <p className="account-settings-note">{ar ? "يبدأ الموقع دائمًا بالوضع النهاري؛ اختيارك هنا يطبَّق على هذه الزيارة فقط." : "The site always starts in light mode; your choice here applies to this visit only."}</p>
        <Link href="/dashboard/notifications" className="b27-pref-row b27-pref-link">
          <Icon path={ICONS.bell} />
          <span className="b27-pref-label">{ar ? "الإشعارات" : "Notifications"}</span>
          {summary && !summary.notificationsError && summary.unreadNotifications > 0 && (
            <span className="b27-count-badge">{summary.unreadNotifications}</span>
          )}
        </Link>
        <Link href="/dashboard/messages" className="b27-pref-row b27-pref-link">
          <Icon path={ICONS.mail} />
          <span className="b27-pref-label">{ar ? "الرسائل" : "Messages"}</span>
        </Link>
      </section>

      <section className="account-settings-card b27-card" aria-labelledby="b27-dashboards-title">
        {cardHeading(ICONS.grid, ar ? "لوحاتي" : "My dashboards", "b27-dashboards-title")}
        {dashboardRows.map((row) => (
          <Link key={row.href + row.label} href={row.href} className="b27-pref-row b27-pref-link">
            <Icon path={ICONS.grid} />
            <span className="b27-pref-label">{row.label}</span>
          </Link>
        ))}
      </section>

      <section className="account-settings-card b27-card b27-logout-card" aria-labelledby="b27-logout-title">
        <h2 id="b27-logout-title" className="b27-card-heading"><Icon path={ICONS.logout} /> {ar ? "تسجيل الخروج" : "Sign out"}</h2>
        <p className="account-settings-note">{ar ? "إنهاء جلسة هذا الجهاز فقط؛ بياناتك ودوراتك وشهاداتك محفوظة في حسابك." : "Ends this device's session only; your data, courses and certificates stay in your account."}</p>
        <form action={signOutAction}>
          <button type="submit" className="button b27-logout-button"><Icon path={ICONS.logout} /> {ar ? "تسجيل الخروج" : "Sign out"}</button>
        </form>
      </section>
    </div>
  );

  const body = (
    <>
      <div role="tablist" aria-label={ar ? "إعدادات الحساب" : "Account settings"} className="b27-tabbar">
        {tabs.map((item) => (
          <button key={item.id} type="button" role="tab" aria-selected={tab === item.id}
            className={tab === item.id ? "b27-tab-active" : undefined}
            onClick={() => selectTab(item.id)}>
            <Icon path={item.icon} /> {item.label}
          </button>
        ))}
      </div>
      {message && (
        <div role="status" className={`b27-banner ${message.ok ? "b27-banner-ok" : "b27-banner-error"}`}>{message.text}</div>
      )}
      {tab === "personal" ? personalTab : tab === "security" ? securityTab : preferencesTab}
    </>
  );

  if (variant === "window") {
    return <div className="account-settings-window b27-window" dir={ar ? "rtl" : "ltr"}>{body}</div>;
  }

  return (
    <main className="account-settings-page b27-page" dir={ar ? "rtl" : "ltr"}>
      <button type="button" className="b27-back" onClick={() => router.back()}>
        <span className="b27-back-icon"><Icon path={ICONS.back} /></span> {ar ? "العودة" : "Back"}
      </button>
      <div className="b27-header">
        <span className="b27-header-tile"><Icon path={ICONS.user} /></span>
        <div>
          <h1>{ar ? "إعدادات الحساب" : "Account settings"}</h1>
          <p>{ar ? "بياناتك الشخصية وأمان حسابك وتفضيلاتك" : "Your personal details, account security and preferences"}</p>
        </div>
      </div>
      {body}
    </main>
  );
}
