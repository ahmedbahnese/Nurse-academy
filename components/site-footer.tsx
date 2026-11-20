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
        <div className="footer-note">{ar ? "هذا نموذج واجهة ببيانات توضيحية فقط. لا توجد حسابات فعلية أو تسجيل أو حفظ بيانات أو بيع أو خدمات تعليمية معتمدة." : "This interface is a prototype with illustrative sample data. There are no real accounts, submissions, data storage, sales, or accredited learning services."}</div>
      </div>
    </footer>
  );
}
