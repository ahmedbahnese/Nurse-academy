"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { AvatarMenu, type AvatarMenuUser } from "@/components/avatar-menu";
import { useLanguage } from "@/components/language-provider";
import { useThemePreference } from "@/components/theme-provider";
import { BrandMark } from "@/components/brand-mark";
import { InstallAppButton } from "@/components/install-app-button";
import { MobileMenuButton } from "@/components/mobile-nav";
import { DEFAULT_SITE_SETTINGS, visibleSorted, type SiteSettings } from "@/lib/site-settings";

/**
 * Site header (Batches 13–14). The header lives in the root layout, so
 * what is here is visible on EVERY page:
 *
 * - Theme toggle sits right next to the language toggle; the site always
 *   starts light (see theme-provider).
 * - Signed-in users get the shared WhatsApp-style avatar menu
 *   (components/avatar-menu): profile header with a changeable photo,
 *   dashboard, account settings in a floating window, switch account,
 *   and log out at the bottom.
 * - The header cannot read the user server-side: a dynamic read in the
 *   shared layout would flip the whole app dynamic (the Batch 11/12
 *   lesson). It fetches /api/me once after hydration instead; until the
 *   fetch lands it shows the sign-in link, exactly as before.
 */
export function SiteHeader({
  disabledModules = [],
  identity = DEFAULT_SITE_SETTINGS.identity,
  menu = DEFAULT_SITE_SETTINGS.menu
}: {
  disabledModules?: string[];
  identity?: SiteSettings["identity"];
  menu?: SiteSettings["menu"];
}) {
  const pathname = usePathname();
  const { locale, toggleLocale } = useLanguage();
  const { preference, setPreference } = useThemePreference();
  const disabled = new Set(disabledModules);
  const copy = locale === "ar"
    ? { account: "حسابي / الدخول", cta: "الدورات المنشورة", lang: "English", themeLight: "التبديل إلى الوضع الليلي", themeDark: "التبديل إلى الوضع النهاري" }
    : { account: "Account / Sign in", cta: "Published courses", lang: "العربية", themeLight: "Switch to dark mode", themeDark: "Switch to light mode" };

  // Menu links come from the Website CMS (Batch 19); defaults are the
  // pre-CMS three links. The courses module toggle still hides /catalog.
  const nav = visibleSorted(menu)
    .filter((item) => !(item.url === "/catalog" && disabled.has("courses")))
    .map((item) => ({
      href: item.url,
      label: locale === "ar" ? item.labelAr || item.labelEn : item.labelEn || item.labelAr
    }));
  const siteName = locale === "ar" ? identity.siteNameAr : identity.siteNameEn;
  const tagline = locale === "ar" ? identity.taglineAr : identity.taglineEn;

  const [user, setUser] = useState<AvatarMenuUser | null | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/me", { credentials: "same-origin" })
      .then((response) => (response.ok ? response.json() : { user: null }))
      .then((data: { user?: AvatarMenuUser | null }) => {
        if (!cancelled) setUser(data.user ?? null);
      })
      .catch(() => {
        if (!cancelled) setUser(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const dark = preference === "dark";

  return (
    <header className="site-header">
      <div className="container header-inner">
        <MobileMenuButton />
        <Link href="/" className="brand" aria-label={`${identity.siteNameEn} home`}>
          {identity.logoUrl ? (
            // CMS logo URL (sanitized http/https or internal path).
            // eslint-disable-next-line @next/next/no-img-element
            <img className="brand-mark brand-mark-image" src={identity.logoUrl} alt={siteName} />
          ) : (
            <BrandMark />
          )}
          <span className="brand-name"><strong>{siteName}</strong>{tagline ? <span>{tagline}</span> : null}</span>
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
          <InstallAppButton ar={locale === "ar"} />
          {!disabled.has("courses") && (
            <Link className="button button-primary button-small" href="/catalog">{copy.cta}</Link>
          )}
          {user ? (
            <AvatarMenu user={user} />
          ) : (
            <Link href="/login" className="header-account-link" aria-current={pathname === "/login" ? "page" : undefined}>{copy.account}</Link>
          )}
        </div>
      </div>
    </header>
  );
}
