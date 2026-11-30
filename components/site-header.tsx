"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLanguage } from "@/components/language-provider";
import { BrandMark } from "@/components/brand-mark";

/**
 * `disabledModules` hides nav entries whose module the admin switched
 * off: catalog maps to the `courses` module; academies and instructors
 * are not modules and are always shown. The "Published courses" CTA
 * also points at /catalog, so it is hidden together with the catalog
 * entry when `courses` is disabled. Language toggle and brand are
 * untouched. Defaults to [] (nothing hidden) so existing usages keep
 * working; the root layout passes the real list.
 */
export function SiteHeader({ disabledModules = [] }: { disabledModules?: string[] }) {
  const pathname = usePathname();
  const { locale, toggleLocale } = useLanguage();
  const disabled = new Set(disabledModules);
  const copy = locale === "ar"
    ? { catalog: "الدورات", academies: "الأكاديميات", instructors: "المدرسون", account: "حسابي / الدخول", cta: "الدورات المنشورة", lang: "English" }
    : { catalog: "Courses", academies: "Academies", instructors: "Instructors", account: "Account / Sign in", cta: "Published courses", lang: "العربية" };

  const nav = [
    { href: "/catalog", label: copy.catalog, module: "courses" },
    { href: "/academies", label: copy.academies, module: null },
    { href: "/instructors", label: copy.instructors, module: null },
    { href: "/login", label: copy.account, module: null }
  ].filter((item) => item.module === null || !disabled.has(item.module));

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
          <button type="button" className="language-toggle" onClick={toggleLocale} aria-label={locale === "ar" ? "Switch to English" : "التبديل إلى العربية"}>{copy.lang}</button>
          {!disabled.has("courses") && (
            <Link className="button button-primary button-small" href="/catalog">{copy.cta}</Link>
          )}
        </div>
      </div>
    </header>
  );
}
