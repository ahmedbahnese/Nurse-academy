import type { Metadata } from "next";
import { PageHero } from "@/components/page-hero";
import { InstructorsDirectory } from "@/components/instructors-directory";

export const metadata: Metadata = {
  title: "المدرسون",
  description: "استكشف ملفات المدرسين التجريبية والدورات المرتبطة بها في Nurse Academy."
};

export default function InstructorsPage() {
  return <><PageHero title={{ ar: "المدرسون", en: "Instructors" }} description={{ ar: "تعرّف على شكل الملفات المهنية العامة وكيف ترتبط بالدورات في السوق.", en: "Preview public instructor profiles and how they connect to marketplace courses." }} /><InstructorsDirectory /></>;
}
