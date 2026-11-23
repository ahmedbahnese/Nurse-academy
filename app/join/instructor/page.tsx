import type { Metadata } from "next";
import { DemoJoinForm } from "@/components/demo-join-form";
import { PageHero } from "@/components/page-hero";
import { createSeoMetadata } from "@/lib/seo";

export const metadata: Metadata = createSeoMetadata({
  title: "معاينة ملف مدرس تمريض",
  description: "استكشف نموذجًا تجريبيًا لملف مدرس تمريض في Nurse Academy. لا يُنشأ حساب أو ملف مهني ولا تُرسل معلومات.",
  path: "/join/instructor",
  keywords: ["معاينة ملف مدرس", "مدرس تمريض", "نموذج تجريبي"],
  index: false,
  follow: true
});

export default function InstructorJoinPage() {
  return <><PageHero title={{ ar: "معاينة ملف المدرس", en: "Instructor profile preview" }} description={{ ar: "تعرّف على شكل الملف العام المقترح، دون إنشاء حساب أو إرسال معلومات.", en: "Preview a proposed public profile without creating an account or submitting information." }} parent={{ href: "/join", ar: "الانضمام", en: "Join" }} /><DemoJoinForm kind="instructor" /></>;
}
