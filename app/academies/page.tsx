import type { Metadata } from "next";
import { PageHero } from "@/components/page-hero";
import { AcademiesDirectory } from "@/components/academies-directory";
import { createSeoMetadata } from "@/lib/seo";

export const metadata: Metadata = createSeoMetadata({
  title: "أكاديميات التمريض والتعليم الصحي",
  description: "تصفح صفحات توضيحية للأكاديميات في سوق Nurse Academy. الملفات المعروضة نماذج تجريبية وليست جهات تعليمية حقيقية أو معتمدة.",
  path: "/academies",
  keywords: ["أكاديميات تمريض", "التعليم الصحي", "ملفات تجريبية"],
  index: false,
  follow: true
});

export default function AcademiesPage() {
  return (
    <>
      <PageHero
        title={{ ar: "الأكاديميات", en: "Academies" }}
        description={{ ar: "صفحات تجريبية توضّح كيف يمكن للأكاديميات عرض هويتها ودوراتها التعليمية.", en: "Sample profiles demonstrating how academies could present their identity and courses." }}
      />
      <AcademiesDirectory />
    </>
  );
}
