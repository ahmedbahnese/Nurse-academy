import type { Metadata } from "next";
import { PageHero } from "@/components/page-hero";
import { AcademiesDirectory } from "@/components/academies-directory";

export const metadata: Metadata = {
  title: "الأكاديميات",
  description: "تعرّف على صفحات الأكاديميات التعليمية في السوق التجريبي لـ Nurse Academy."
};

export default function AcademiesPage() {
  return <><PageHero title={{ ar: "الأكاديميات", en: "Academies" }} description={{ ar: "صفحات تجريبية توضّح كيف يمكن للأكاديميات عرض هويتها ودوراتها التعليمية.", en: "Sample profiles demonstrating how academies could present their identity and courses." }} /><AcademiesDirectory /></>;
}
