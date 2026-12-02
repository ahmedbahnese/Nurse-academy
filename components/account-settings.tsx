"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type FormEvent, type ChangeEvent } from "react";
import { changeAccountPasswordAction, saveAccountProfileAction } from "@/app/account/settings/actions";
import { AccountAvatar, removeLocalAccountAvatar, saveLocalAccountAvatar } from "@/components/account-avatar";
import { useLanguage } from "@/components/language-provider";
import { useThemePreference, type ThemePreference } from "@/components/theme-provider";
import { validateAvatarFile } from "@/lib/avatar-upload";

type Locale = "ar" | "en";
type Props = { userId: string; displayName: string; email: string; locale: Locale; variant?: "page" | "window" };

/**
 * Account settings form. Used as a full page (/account/settings) and —
 * Batch 13 — inside a floating window opened from the avatar menu in
 * the header. In "window" variant the page shell (heading + back link)
 * is skipped because the window carries its own title and close button.
 */
export function AccountSettings({ userId, displayName, email, locale: initialLocale, variant = "page" }: Props) {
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
  return <main className="account-settings-page" dir={ar ? "rtl" : "ltr"}>
    <div className="account-settings-shell">
      <div className="account-settings-heading">
        <div><span className="section-kicker">{ar ? "حسابك" : "YOUR ACCOUNT"}</span><h1>{ar ? "إعدادات الحساب" : "Account settings"}</h1><p>{ar ? "تحكّمي في بيانات الملف والمظهر وأمان الدخول." : "Manage your profile, appearance, and sign-in security."}</p></div>
        <Link className="button button-secondary button-small" href="/dashboard">{ar ? "العودة إلى اللوحة" : "Back to dashboard"}</Link>
      </div>
      {body}
    </div>
  </main>;
}
