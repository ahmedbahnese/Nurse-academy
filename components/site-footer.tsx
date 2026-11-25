"use client";

import Link from "next/link";
import { BrandMark } from "@/components/brand-mark";
import { useLanguage } from "@/components/language-provider";

export function SiteFooter() {
  const { locale } = useLanguage();
  const ar = locale === "ar";
  return (
    <footer className="site-footer">
      <div className="container footer-inner">
        <div>
          <Link href="/" className="brand"><BrandMark /><span className="brand-name"><strong>Nurse Academy</strong><span>LEARN · CARE · EXCEL</span></span></Link>
          <p className="footer-copy">{ar ? "منصة تعليمية لمتابعة دورات التمريض المنشورة." : "A learning platform for published nursing courses."}</p>
        </div>
        <div className="footer-links">
          <Link href="/catalog">{ar ? "الدورات" : "Courses"}</Link>
          <Link href="/academies">{ar ? "الأكاديميات" : "Academies"}</Link>
          <Link href="/instructors">{ar ? "المدرسون" : "Instructors"}</Link>
        </div>
        <div className="footer-note">{ar ? "لا تظهر إلا الدورات والملفات العامة المنشورة فعليًا والمصرح بعرضها." : "Only actually published courses and public profiles authorized for display are shown."}</div>
      </div>
    </footer>
  );
}
