"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { switchAccountAction, signOutAction } from "@/app/auth/actions";
import { AccountAvatar } from "@/components/account-avatar";
import { AccountSettings } from "@/components/account-settings";
import { FloatingWindow } from "@/components/floating-window";
import { useLanguage } from "@/components/language-provider";
import { useThemePreference } from "@/components/theme-provider";
import { BrandMark } from "@/components/brand-mark";

type HeaderUser = {
  id: string;
  displayName: string;
  email: string;
  preferredLanguage: "ar" | "en";
};

/**
 * Site header (Batch 13). The header lives in the root layout, so what is
 * here is visible on EVERY page:
 *
 * - Theme toggle sits right next to the language toggle.
 * - Signed-in users get an avatar button: a menu with their dashboard,
 *   account settings (opens as a draggable floating window, not a page),
 *   switch account (signs out and forces the provider's account chooser),
 *   and sign out.
 * - The header cannot read the user server-side: a dynamic read in the
 *   shared layout would flip the whole app dynamic (the Batch 11/12
 *   lesson). It fetches /api/me once after hydration instead; until the
 *   fetch lands it shows the sign-in link, exactly as before.
 */
export function SiteHeader({ disabledModules = [] }: { disabledModules?: string[] }) {
  const pathname = usePathname();
  const { locale, toggleLocale } = useLanguage();
  const { preference, setPreference } = useThemePreference();
  const disabled = new Set(disabledModules);
  const copy = locale === "ar"
    ? { catalog: "الدورات", academies: "الأكاديميات", instructors: "المدرسون", account: "حسابي / الدخول", cta: "الدورات المنشورة", lang: "English", themeLight: "التبديل إلى الوضع الليلي", themeDark: "التبديل إلى الوضع النهاري", menu: "قائمة الحساب", dashboard: "لوحتي", settings: "إعدادات الحساب", switchAccount: "تبديل الحساب", signOut: "تسجيل الخروج" }
    : { catalog: "Courses", academies: "Academies", instructors: "Instructors", account: "Account / Sign in", cta: "Published courses", lang: "العربية", themeLight: "Switch to dark mode", themeDark: "Switch to light mode", menu: "Account menu", dashboard: "My dashboard", settings: "Account settings", switchAccount: "Switch account", signOut: "Sign out" };

  const nav = [
    { href: "/catalog", label: copy.catalog, module: "courses" },
    { href: "/academies", label: copy.academies, module: null },
    { href: "/instructors", label: copy.instructors, module: null },
  ].filter((item) => item.module === null || !disabled.has(item.module));

  const [user, setUser] = useState<HeaderUser | null | undefined>(undefined);
  const [menuOpen, setMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const menuWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/me", { credentials: "same-origin" })
      .then((response) => (response.ok ? response.json() : { user: null }))
      .then((data: { user?: HeaderUser | null }) => {
        if (!cancelled) setUser(data.user ?? null);
      })
      .catch(() => {
        if (!cancelled) setUser(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Close the avatar menu on an outside click or Escape.
  useEffect(() => {
    if (!menuOpen) return;
    function onPointerDown(event: MouseEvent) {
      if (menuWrapRef.current && !menuWrapRef.current.contains(event.target as Node)) setMenuOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setMenuOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  const dark = preference === "dark";
  const displayName = user?.displayName.trim() || user?.email.split("@")[0] || "";

  return (
    <header className="site-header">
      <div className="container header-inner">
        <Link href="/" className="brand" aria-label="Nurse Academy home">
          <BrandMark />
          <span className="brand-name"><strong>Nurse Academy</strong><span>LEARN · CARE · EXCEL</span></span>
        </Link>
        <nav className="primary-nav" aria-label={locale === "ar" ? "التنقل الرئيسي" : "Main navigation"}>
          {nav.map((item) => (
            <Link key={item.href} href={item.href} aria-current={pathname === item.href ? "page" : undefined}>{item.label}</Link>
          ))}
        </nav>
        <div className="header-actions">
          <button
            type="button"
            className="theme-toggle"
            onClick={() => setPreference(dark ? "light" : "dark")}
            aria-label={dark ? copy.themeDark : copy.themeLight}
            title={dark ? copy.themeDark : copy.themeLight}
          >
            {dark ? (
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" /></svg>
            ) : (
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M20.5 15.5A8.5 8.5 0 0 1 8.5 3.5 8.7 8.7 0 1 0 20.5 15.5Z" /><path d="M16 3v3M14.5 4.5h3" /></svg>
            )}
          </button>
          <button type="button" className="language-toggle" onClick={toggleLocale} aria-label={locale === "ar" ? "Switch to English" : "التبديل إلى العربية"}>{copy.lang}</button>
          {!disabled.has("courses") && (
            <Link className="button button-primary button-small" href="/catalog">{copy.cta}</Link>
          )}
          {user ? (
            <div className="avatar-menu-wrap" ref={menuWrapRef}>
              <button
                type="button"
                className="avatar-menu-button"
                aria-label={copy.menu}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((open) => !open)}
              >
                <AccountAvatar userId={user.id} name={displayName} className="header-avatar" />
              </button>
              {menuOpen && (
                <div className="avatar-menu" role="menu">
                  <div className="avatar-menu-header">
                    <strong>{displayName}</strong>
                    <span dir="ltr">{user.email}</span>
                  </div>
                  <Link role="menuitem" className="avatar-menu-item" href="/dashboard" onClick={() => setMenuOpen(false)}>{copy.dashboard}</Link>
                  <button
                    type="button"
                    role="menuitem"
                    className="avatar-menu-item"
                    onClick={() => {
                      setMenuOpen(false);
                      setSettingsOpen(true);
                    }}
                  >{copy.settings}</button>
                  <form action={switchAccountAction}>
                    <button type="submit" role="menuitem" className="avatar-menu-item">{copy.switchAccount}</button>
                  </form>
                  <form action={signOutAction}>
                    <button type="submit" role="menuitem" className="avatar-menu-item avatar-menu-item-danger">{copy.signOut}</button>
                  </form>
                </div>
              )}
            </div>
          ) : (
            <Link href="/login" className="header-account-link" aria-current={pathname === "/login" ? "page" : undefined}>{copy.account}</Link>
          )}
        </div>
      </div>
      {settingsOpen && user && (
        <FloatingWindow
          title={locale === "ar" ? "إعدادات الحساب" : "Account settings"}
          onClose={() => setSettingsOpen(false)}
          closeLabel={locale === "ar" ? "إغلاق" : "Close"}
          width={640}
          dir={locale === "ar" ? "rtl" : "ltr"}
        >
          <AccountSettings
            variant="window"
            userId={user.id}
            displayName={user.displayName}
            email={user.email}
            locale={user.preferredLanguage}
          />
        </FloatingWindow>
      )}
    </header>
  );
}
