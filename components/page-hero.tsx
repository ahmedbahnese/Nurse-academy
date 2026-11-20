"use client";

import Link from "next/link";
import { useLanguage } from "@/components/language-provider";

export function PageHero({ title, description, parent }: { title: { ar: string; en: string }; description: { ar: string; en: string }; parent?: { href: string; ar: string; en: string } }) {
  const { locale } = useLanguage();
  return (
    <section className="page-hero">
      <div className="container">
        {parent && <div className="breadcrumbs"><Link href="/">{locale === "ar" ? "الرئيسية" : "Home"}</Link><span>›</span><Link href={parent.href}>{parent[locale]}</Link></div>}
        {!parent && <div className="breadcrumbs"><Link href="/">{locale === "ar" ? "الرئيسية" : "Home"}</Link><span>›</span><span>{locale === "ar" ? "السوق" : "Marketplace"}</span></div>}
        <h1 className="page-title">{title[locale]}</h1>
        <p className="page-description">{description[locale]}</p>
      </div>
    </section>
  );
}
