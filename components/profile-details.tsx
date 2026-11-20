"use client";

import Link from "next/link";
import { CourseCard } from "@/components/course-card";
import { useLanguage } from "@/components/language-provider";
import type { Course, Localized } from "@/lib/demo-data";

type ProfileDetailsProps = {
  kind: "academy" | "instructor";
  description: Localized;
  focus: Localized;
  courses: Course[];
};

export function ProfileDetails({ kind, description, focus, courses }: ProfileDetailsProps) {
  const { locale } = useLanguage();
  const isArabic = locale === "ar";
  const isAcademy = kind === "academy";

  return (
    <section className="section">
      <div className="container">
        <div className="demo-banner">
          <span className="demo-icon" aria-hidden="true">i</span>
          <span>
            <strong>
              {isAcademy
                ? (isArabic ? "نموذج توضيحي / Sample" : "Sample / نموذج توضيحي")
                : (isArabic ? "ملف تجريبي — غير موثّق / Sample profile — not verified" : "Sample profile — not verified / ملف تجريبي — غير موثّق")}
            </strong>
            {isAcademy
              ? (isArabic
                ? "هذه بيانات افتراضية لعرض شكل الصفحة، ولا تمثل أكاديمية أو اعتمادًا حقيقيًا."
                : "Fictional content for this preview; it does not represent a real academy or accreditation.")
              : (isArabic
                ? "المعلومات افتراضية لتوضيح تصميم الملف فقط، وليست إثباتًا لهوية أو مؤهل مهني."
                : "Fictional details for layout only; they do not verify identity or professional qualifications.")}
          </span>
        </div>

        <div className="detail-card" style={{ marginTop: 20 }}>
          <span className="lesson-chip">{focus[locale]}</span>
          <p style={{ marginTop: 15 }}>{description[locale]}</p>
          {isAcademy && (
            <Link href="/join/academy" className="button button-secondary">
              {isArabic ? "اقتراح إنشاء أكاديمية تجريبية" : "Preview the academy setup"}
            </Link>
          )}
        </div>

        <div className="section-head" style={{ marginTop: 38 }}>
          <div>
            <span className="section-kicker">
              {isAcademy
                ? (isArabic ? "الدورات المرتبطة" : "Related courses")
                : (isArabic ? "أمثلة محتوى" : "Sample content")}
            </span>
            <h2 className="section-title">
              {isAcademy
                ? (isArabic ? "دورات هذه الأكاديمية — عينات" : "Sample courses from this academy")
                : (isArabic ? "دورات مرتبطة بالملف" : "Courses linked to this profile")}
            </h2>
          </div>
        </div>
        <div className="course-grid">
          {courses.map((course) => <CourseCard key={course.slug} course={course} />)}
        </div>
      </div>
    </section>
  );
}
