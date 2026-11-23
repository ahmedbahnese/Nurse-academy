import type { Metadata } from "next";
import { PageHero } from "@/components/page-hero";
import { InstructorsDirectory } from "@/components/instructors-directory";
import { createSeoMetadata } from "@/lib/seo";

export const metadata: Metadata = createSeoMetadata({
  title: "مدرسو التمريض والدورات التعليمية",
  description: "استكشف نماذج توضيحية لملفات مدرسي التمريض والدورات المرتبطة بها في Nurse Academy. الملفات الحالية تجريبية وغير موثقة.",
  path: "/instructors",
  keywords: ["مدرسو تمريض", "تعليم التمريض", "ملفات مدرسين تجريبية"],
  index: false,
  follow: true
});

export default function InstructorsPage() {
  return <><PageHero title={{ ar: "المدرسون", en: "Instructors" }} description={{ ar: "تعرّف على شكل الملفات المهنية العامة وكيف ترتبط بالدورات في السوق.", en: "Preview public instructor profiles and how they connect to marketplace courses." }} /><InstructorsDirectory /></>;
}
