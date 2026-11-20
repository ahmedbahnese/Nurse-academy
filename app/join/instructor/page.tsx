import type { Metadata } from "next";
import { DemoJoinForm } from "@/components/demo-join-form";
import { PageHero } from "@/components/page-hero";

export const metadata: Metadata = { title: "ملف مدرس تجريبي", description: "معاينة نموذج ملف مدرس؛ لا تُرسل البيانات." };

export default function InstructorJoinPage() {
  return <><PageHero title={{ ar: "معاينة ملف المدرس", en: "Instructor profile preview" }} description={{ ar: "تعرّف على شكل الملف العام المقترح، دون إنشاء حساب أو إرسال معلومات.", en: "Preview a proposed public profile without creating an account or submitting information." }} parent={{ href: "/join", ar: "الانضمام", en: "Join" }} /><DemoJoinForm kind="instructor" /></>;
}
