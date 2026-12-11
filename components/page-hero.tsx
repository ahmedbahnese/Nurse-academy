"use client";

import Link from "next/link";
import { useLanguage } from "@/components/language-provider";
import { BilingualText } from "@/components/bilingual-text";

/**
 * Page hero. By default the title/description follow the interface
 * locale. Batch 13: with `bilingual` the title shows BOTH languages —
 * English as the main line, Arabic smaller underneath — for course
 * pages, where Ahmed wants the name readable in both languages.
 */
export function PageHero({ title, description, parent, bilingual = false }: { title: { ar: string; en: string }; description: { ar: string; en: string }; parent?: { href: string; ar: string; en: string }; bilingual?: boolean }) {
  const { locale } = useLanguage();
  return (
    <section className="page-hero">
      <div className="container">
        {parent && <div className="breadcrumbs"><Link href="/">{locale === "ar" ? "الرئيسية" : "Home"}</Link><span>›</span><Link href={parent.href}>{parent[locale]}</Link></div>}
        {!parent && <div className="breadcrumbs"><Link href="/">{locale === "ar" ? "الرئيسية" : "Home"}</Link><span>›</span><span>{locale === "ar" ? "السوق" : "Marketplace"}</span></div>}
        {bilingual ? (
          <h1 className="page-title">
            <span className="course-title-bilingual">
              <span className="course-title-main" dir="ltr" lang="en">{title.en || title.ar}</span>
              {title.en && title.ar && <span className="course-title-secondary" dir="rtl" lang="ar">{title.ar}</span>}
            </span>
          </h1>
        ) : (
          <h1 className="page-title">{title[locale]}</h1>
        )}
        {bilingual ? (
          <p className="page-description"><BilingualText en={description.en} ar={description.ar} /></p>
        ) : (
          <p className="page-description">{description[locale]}</p>
        )}
      </div>
    </section>
  );
}
