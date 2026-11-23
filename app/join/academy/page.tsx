import type { Metadata } from "next";
import { DemoJoinForm } from "@/components/demo-join-form";
import { PageHero } from "@/components/page-hero";
import { createSeoMetadata } from "@/lib/seo";

export const metadata: Metadata = createSeoMetadata({
  title: "معاينة إنشاء صفحة أكاديمية",
  description: "استكشف نموذجًا تجريبيًا لصفحة أكاديمية في Nurse Academy. لا تُنشأ أكاديمية فعلية ولا تُرسل البيانات.",
  path: "/join/academy",
  keywords: ["معاينة أكاديمية", "تعليم التمريض", "نموذج تجريبي"],
  index: false,
  follow: true
});

export default function AcademyJoinPage() {
  return <><PageHero title={{ ar: "معاينة إنشاء أكاديمية", en: "Create academy preview" }} description={{ ar: "معاينة للحقول المقترحة في صفحة أكاديمية عامة. لا يتم إنشاء كيان فعلي.", en: "Preview proposed fields for a public academy page. No real academy is created." }} parent={{ href: "/join", ar: "الانضمام", en: "Join" }} /><DemoJoinForm kind="academy" /></>;
}
