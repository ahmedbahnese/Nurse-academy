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
          <p className="footer-copy">{ar ? "سوق تجريبي لاكتشاف التعلّم من جهات متعددة." : "A demo marketplace for discovering learning from multiple providers."}</p>
        </div>
        <div className="footer-links">
          <Link href="/catalog">{ar ? "الدورات" : "Courses"}</Link>
          <Link href="/academies">{ar ? "الأكاديميات" : "Academies"}</Link>
          <Link href="/instructors">{ar ? "المدرسون" : "Instructors"}</Link>
          <Link href="/join">{ar ? "انضم إلينا" : "Join us"}</Link>
        </div>
        <div className="footer-note">{ar ? "تسجيل حساب الطالب متاح. ملفات الأكاديميات والمدرسين والدورات غير المنشورة بيانات توضيحية؛ لا تتوفر مشتريات أو خدمات تعليمية معتمدة." : "Student account registration is available. Academy and instructor profiles, and unpublished courses, are illustrative samples; purchases and accredited learning services are not offered."}</div>
      </div>
    </footer>
  );
}
