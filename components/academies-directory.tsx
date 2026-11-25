"use client";

import { useLanguage } from "@/components/language-provider";

export function AcademiesDirectory() {
  const { locale } = useLanguage();
  const ar = locale === "ar";
  return <section className="section"><div className="container"><div className="empty-state"><h2>{ar ? "لا توجد أكاديميات منشورة حاليًا" : "No published academies yet"}</h2><p>{ar ? "سيعرض هذا الدليل ملفات الأكاديميات الفعلية عندما تتوفر سجلات عامة مخولة. لا تُعرض ملفات أو أرقام تجريبية." : "This directory will list real academy profiles when authorized public records are available. No sample profiles or counts are shown."}</p></div></div></section>;
}
