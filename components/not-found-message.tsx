"use client";

import Link from "next/link";
import { useLanguage } from "@/components/language-provider";

export function NotFoundMessage() {
  const { locale } = useLanguage();
  const isArabic = locale === "ar";

  return (
    <section className="section">
      <div className="container empty-state">
        <span className="eyebrow">404 · Nurse Academy</span>
        <h1 className="page-title" style={{ marginTop: 12 }}>
          {isArabic ? "الصفحة غير موجودة" : "Page not found"}
        </h1>
        <p>
          {isArabic
            ? "قد يكون الرابط غير صحيح أو أن العنصر غير متاح في بيانات المعاينة."
            : "The link may be incorrect, or this item may not be included in the preview data."}
        </p>
        <Link className="button button-primary" href="/catalog" style={{ marginTop: 12 }}>
          {isArabic ? "العودة إلى الدورات" : "Back to courses"}
        </Link>
      </div>
    </section>
  );
}
