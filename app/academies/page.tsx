import type { Metadata } from "next";
import { PageHero } from "@/components/page-hero";
import { AcademiesDirectory } from "@/components/academies-directory";
import { createSeoMetadata } from "@/lib/seo";

export const metadata: Metadata = createSeoMetadata({
  title: "أكاديميات التمريض والتعليم الصحي",
  description: "دليل ملفات الأكاديميات العامة المنشورة في Nurse Academy.",
  path: "/academies",
  keywords: ["أكاديميات تمريض", "التعليم الصحي"],
  index: false,
  follow: true
});

export default function AcademiesPage() {
  return <><PageHero title={{ ar: "الأكاديميات", en: "Academies" }} description={{ ar: "يعرض هذا الدليل ملفات الأكاديميات العامة المنشورة والمصرح بها فقط.", en: "This directory shows only published and authorized public academy profiles." }} /><AcademiesDirectory /></>;
}
