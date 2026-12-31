import type { Metadata } from "next";
import Link from "next/link";
import { requireCourseManager } from "@/lib/auth";
import { isNurseAiEnabled } from "@/lib/nurse-ai";
import { createSeoMetadata } from "@/lib/seo";
import { TeacherAiBuilder } from "@/components/teacher-ai-builder";

export const dynamic = "force-dynamic";
export const metadata: Metadata = createSeoMetadata({
  title: "مساعد المدرس بالذكاء الاصطناعي",
  description: "محادثة للمدرس لإنشاء دورة مسودة ورفع الفيديو وأسئلة الامتحان والمعاينة والنشر.",
  path: "/dashboard/instructor/ai-builder",
  index: false,
  follow: false,
});

export default async function TeacherAiBuilderPage() {
  const user = await requireCourseManager();
  const isEnglish = user.preferredLanguage === "en";
  return (
    <main className="section" dir={isEnglish ? "ltr" : "rtl"}>
      <div className="container">
        <Link href="/dashboard/instructor" className="instructor-back">
          ← {isEnglish ? "Instructor dashboard" : "لوحة المدرس"}
        </Link>
        <header className="page-heading">
          <span className="eyebrow">
            <span className="eyebrow-dot" />
            TEACHER AI · COURSE BUILDER
          </span>
          <h1>{isEnglish ? "Teacher AI course builder" : "مساعد المدرس بالذكاء الاصطناعي"}</h1>
          <p>
            {isEnglish
              ? "In one chat: name your course, add a lesson and upload its video, paste exam questions, open the draft preview link, then publish — each step only after your confirmation."
              : "في محادثة واحدة: سمِّ دورتك، أضف درسًا وارفع فيديوه، الصق أسئلة الامتحان، افتح رابط معاينة المسودة، ثم انشر — وكل خطوة بتأكيدك أنت."}
          </p>
        </header>
        <TeacherAiBuilder isEnglish={isEnglish} aiEnabled={isNurseAiEnabled()} />
      </div>
    </main>
  );
}
