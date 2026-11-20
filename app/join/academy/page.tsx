import type { Metadata } from "next";
import { DemoJoinForm } from "@/components/demo-join-form";
import { PageHero } from "@/components/page-hero";

export const metadata: Metadata = { title: "أكاديمية تجريبية", description: "معاينة نموذج أكاديمية؛ لا تُرسل البيانات." };

export default function AcademyJoinPage() {
  return <><PageHero title={{ ar: "معاينة إنشاء أكاديمية", en: "Create academy preview" }} description={{ ar: "معاينة للحقول المقترحة في صفحة أكاديمية عامة. لا يتم إنشاء كيان فعلي.", en: "Preview proposed fields for a public academy page. No real academy is created." }} parent={{ href: "/join", ar: "الانضمام", en: "Join" }} /><DemoJoinForm kind="academy" /></>;
}
