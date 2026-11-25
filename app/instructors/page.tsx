import type { Metadata } from "next";
import { PageHero } from "@/components/page-hero";
import { InstructorsDirectory } from "@/components/instructors-directory";
import { createSeoMetadata } from "@/lib/seo";

export const metadata: Metadata = createSeoMetadata({
  title: "مدرسو التمريض والدورات التعليمية",
  description: "دليل ملفات المدرسين العامة المنشورة في Nurse Academy.",
  path: "/instructors",
  keywords: ["مدرسو تمريض", "تعليم التمريض"],
  index: false,
  follow: true
});

export default function InstructorsPage() {
  return <><PageHero title={{ ar: "المدرسون", en: "Instructors" }} description={{ ar: "يعرض هذا الدليل ملفات المدرسين العامة المنشورة والمصرح بها فقط.", en: "This directory shows only published and authorized public instructor profiles." }} /><InstructorsDirectory /></>;
}
