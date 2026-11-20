"use client";

import Link from "next/link";
import { useState } from "react";
import type { Course } from "@/lib/demo-data";
import { useLanguage } from "@/components/language-provider";

export function CourseDetailView({ course }: { course: Course }) {
  const { locale } = useLanguage();
  const ar = locale === "ar";
  const [showLesson, setShowLesson] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const lessons = course.lessons;

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <div className="breadcrumbs"><Link href="/">{ar ? "الرئيسية" : "Home"}</Link><span>›</span><Link href="/catalog">{ar ? "الدورات" : "Courses"}</Link><span>›</span><span>{course.title[locale]}</span></div>
          <div className="eyebrow"><span className="eyebrow-dot" />{ar ? "صفحة دورة تجريبية" : "Sample course page"}</div>
          <h1 className="page-title" style={{ marginTop: 12 }}>{course.title[locale]}</h1>
          <p className="page-description">{course.description[locale]}</p>
        </div>
      </section>
      <section className="section">
        <div className="container detail-layout">
          <div>
            <div className="detail-card">
              <div className="demo-banner"><span className="demo-icon">i</span><span><strong>{ar ? "معاينة تعليمية فقط" : "Learning preview only"}</strong>{ar ? "لا يسجل هذا المثال طالبًا ولا يمنح وصولًا محفوظًا. المحتوى توضيحي وغير معتمد." : "This sample does not enroll a learner or grant stored access. Content is illustrative and not accredited."}</span></div>
              <h2 style={{ marginTop: 22 }}>{ar ? "عن هذه الدورة" : "About this course"}</h2>
              <p>{course.description[locale]} {ar ? "تُستخدم هذه الصفحة لعرض الهيكل المقترح للدورة وكيفية تنظيم الوحدات والموارد." : "This page demonstrates a proposed course structure and how modules and resources could be organized."}</p>
              <div className="directory-meta"><span className="meta-tag">{course.category[locale]}</span><span className="meta-tag">{ar ? "المستوى" : "Level"}: {course.level[locale]}</span></div>
            </div>
            <div className="detail-card">
              <h2>{ar ? "محتوى الدورة" : "Course outline"}</h2>
              <div className="module-list">
                <details className="module" open>
                  <summary>{ar ? "الوحدة الأولى — مدخل ومفاهيم" : "Module 1 — Introduction and concepts"}</summary>
                  <ul>{lessons.map((lesson) => <li key={lesson.title.en}>{lesson.title[locale]} <span className="meta-tag" style={{ marginInlineStart: 7 }}>{lesson.kind[locale]}</span></li>)}</ul>
                </details>
                <details className="module">
                  <summary>{ar ? "الوحدة الثانية — تطبيق تعليمي" : "Module 2 — Learning activity"}</summary>
                  <ul><li>{ar ? "مورد قراءة توضيحي" : "Illustrative reading resource"}</li><li>{ar ? "نشاط مراجعة قصير" : "Short review activity"}</li></ul>
                </details>
              </div>
              <button className="button button-secondary" type="button" style={{ marginTop: 18 }} onClick={() => setShowLesson((value) => !value)}>{showLesson ? (ar ? "إخفاء عينة الدرس" : "Hide lesson sample") : (ar ? "عرض عينة درس" : "Preview a lesson")}</button>
              {showLesson && <div className="sample-lesson" style={{ marginTop: 15 }}>{ar ? "هذه مساحة لعرض مورد تعليمي تجريبي. لا يحتوي المثال على تعليمات طبية أو محتوى سريري معتمد، ولا يتم حفظ تقدم المشاهدة." : "This area previews an educational resource. It contains no medical instructions or accredited clinical content, and viewing progress is not saved."}</div>}
            </div>
            <div className="detail-card">
              <h2>{ar ? "سؤال مراجعة تجريبي" : "Sample review question"}</h2>
              <p>{ar ? "أي عنصر يساعد على جعل مسار التعلّم واضحًا للمتعلم؟" : "Which element helps make a learning path clear to a learner?"}</p>
              <div className="quiz-box">
                <h3>{ar ? "اختر إجابة للمعاينة فقط" : "Choose an answer for preview only"}</h3>
                {[{ id: "a", ar: "تسلسل منظم للوحدات والدروس", en: "A structured sequence of modules and lessons" }, { id: "b", ar: "إخفاء وصف الموارد", en: "Hiding resource descriptions" }].map((answer) => <label className="quiz-option" key={answer.id}><input type="radio" name="sample-quiz" checked={selected === answer.id} onChange={() => setSelected(answer.id)} />{answer[locale]}</label>)}
                {selected && <div className="quiz-feedback">{selected === "a" ? (ar ? "إجابة توضيحية صحيحة — لن تُحفظ." : "Illustratively correct — this will not be saved.") : (ar ? "جرّب الإجابة الأخرى — هذا نشاط تجريبي فقط." : "Try the other option — this is only a sample activity.")}</div>}
              </div>
            </div>
          </div>
          <aside className="detail-card sticky-card">
            <span className="lesson-chip">{ar ? "بيانات تجريبية" : "Sample data"}</span>
            <h2 style={{ marginTop: 15 }}>{ar ? "معلومات الدورة" : "Course information"}</h2>
            <p><strong>{ar ? "المدرس" : "Instructor"}:</strong> <Link className="course-profile-link" href={`/instructors/${course.instructorSlug}`}>{course.instructor[locale]}</Link></p>
            <p><strong>{ar ? "الأكاديمية" : "Academy"}:</strong> <Link className="course-profile-link" href={`/academies/${course.academySlug}`}>{course.academy[locale]}</Link></p>
            <p><strong>{ar ? "الدروس في العينة" : "Lessons in this sample"}:</strong> {lessons.length}</p>
            <Link href="/preview-workspace" className="button button-primary" style={{ width: "100%", marginTop: 12 }}>{ar ? "استكشف مساحة العرض" : "Explore sample workspace"}</Link>
            <p style={{ fontSize: 11 }}>{ar ? "لا يوجد سعر أو تسجيل أو شراء في المرحلة التجريبية." : "No price, enrollment, or purchase is available in this prototype."}</p>
          </aside>
        </div>
      </section>
    </>
  );
}
