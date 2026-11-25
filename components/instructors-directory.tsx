"use client";

import { useLanguage } from "@/components/language-provider";

export function InstructorsDirectory() {
  const { locale } = useLanguage();
  const ar = locale === "ar";
  return <section className="section"><div className="container"><div className="empty-state"><h2>{ar ? "لا توجد ملفات مدرسين عامة منشورة" : "No public instructor profiles yet"}</h2><p>{ar ? "لن تظهر هنا إلا الملفات العامة المنشورة والمصرح بعرضها. لا نستخدم أسماء أو سجلات تجريبية." : "Only public profiles that are actually published and authorized will appear here. No fictional names or records are used."}</p></div></div></section>;
}
