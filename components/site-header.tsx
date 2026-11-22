"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLanguage } from "@/components/language-provider";
import { BrandMark } from "@/components/brand-mark";

export function SiteHeader() {
  const pathname = usePathname();
  const { locale, toggleLocale } = useLanguage();
  const copy = locale === "ar"
    ? { catalog: "الدورات", academies: "الأكاديميات", instructors: "المدرسون", join: "انضم كمدرس", account: "حسابي / الدخول", cta: "استكشف السوق", lang: "English" }
    : { catalog: "Courses", academies: "Academies", instructors: "Instructors", join: "Teach with us", account: "Account / Sign in", cta: "Explore marketplace", lang: "العربية" };

  const nav = [
    { href: "/catalog", label: copy.catalog },
    { href: "/academies", label: copy.academies },
    { href: "/instructors", label: copy.instructors },
    { href: "/login", label: copy.account }
  ];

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
          <Link href="/join">{copy.join}</Link>
        </nav>
        <div className="header-actions">
          <button type="button" className="language-toggle" onClick={toggleLocale} aria-label={locale === "ar" ? "Switch to English" : "التبديل إلى العربية"}>{copy.lang}</button>
          <Link className="button button-primary button-small" href="/catalog">{copy.cta}</Link>
        </div>
      </div>
    </header>
  );
}
