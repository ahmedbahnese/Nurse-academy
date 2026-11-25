"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useLanguage } from "@/components/language-provider";
import { ManagedCourseCard } from "@/components/managed-course-card";
import type { ManagedCourse } from "@/lib/supabase/types";

export function HomeContent({ managedCourses, coursesLoadError }: { managedCourses: ManagedCourse[]; coursesLoadError: boolean }) {
  const { locale } = useLanguage();
  const ar = locale === "ar";
  const [query, setQuery] = useState("");

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    window.location.href = `/catalog${query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ""}`;
  }

  return (
    <>
      <section className="hero">
        <div className="container hero-layout">
          <div>
            <span className="eyebrow"><span className="eyebrow-dot" />{ar ? "تعليم تمريضي موثوق وواضح" : "Clear, trusted nursing education"}</span>
            <h1>{ar ? "مساحة تعليمية تساعدك على مواصلة التعلّم" : "A focused space for continuing your learning"}</h1>
            <p className="hero-copy">{ar ? "استكشف الدورات المنشورة في Nurse Academy وتابع تعلّمك من حسابك الشخصي." : "Explore courses actually published in Nurse Academy and continue learning from your account."}</p>
            <form className="search-box" onSubmit={search} role="search">
              <span className="search-icon" aria-hidden="true">⌕</span>
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={ar ? "ابحث في الدورات المنشورة" : "Search published courses"} aria-label={ar ? "البحث عن الدورات المنشورة" : "Search published courses"} />
              <button className="button button-primary button-small" type="submit">{ar ? "ابحث" : "Search"}</button>
            </form>
            <div className="hero-actions">
              <Link href="/catalog" className="button button-primary">{ar ? "استكشف الدورات" : "Explore courses"}</Link>
              <Link href="/login" className="button button-secondary">{ar ? "دخول حسابك" : "Sign in"}</Link>
            </div>
          </div>
          <div className="hero-visual" aria-hidden="true">
            <div className="hero-card hero-portal-card">
              <span className="hero-portal-mark">N</span>
              <div className="hero-card-title">Nurse Academy</div>
              <div className="hero-card-sub">{ar ? "تعلّم · اعتنِ · تميّز" : "Learn · Care · Excel"}</div>
              <div className="hero-portal-rule" />
              <span className="lesson-chip">{ar ? "بوابة تعليمية" : "Learning portal"}</span>
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          {coursesLoadError ? (
            <div className="data-status data-status-error" role="alert">{ar ? "تعذر تحميل الدورات المنشورة. لم تُستبدل النتائج بمحتوى تجريبي." : "Published courses could not be loaded. No sample records were substituted."}</div>
          ) : managedCourses.length ? (
            <>
              <div className="section-head">
                <div><span className="section-kicker">{ar ? "محتوى متاح فعليًا" : "Available content"}</span><h2 className="section-title">{ar ? "الدورات المنشورة" : "Published courses"}</h2><p className="section-copy">{ar ? "تُعرض هنا الدورات المنشورة فقط." : "Only courses that are actually published are shown here."}</p></div>
                <Link className="text-link" href="/catalog">{ar ? "عرض الكتالوج ←" : "Browse catalog →"}</Link>
              </div>
              <div className="course-grid">{managedCourses.map((course) => <ManagedCourseCard key={course.id} course={course} locale={locale} />)}</div>
            </>
          ) : (
            <div className="empty-state"><h2>{ar ? "لا توجد دورات منشورة حاليًا" : "No courses published yet"}</h2><p>{ar ? "ستظهر الدورات هنا بعد نشرها فعليًا. لا نعرض بطاقات أو سجلات افتراضية." : "Courses will appear here after they are actually published. No fictional cards or records are shown."}</p></div>
          )}
        </div>
      </section>
      <section className="section-tight">
        <div className="container soft-panel">
          <span className="section-kicker">{ar ? "Nurse Academy" : "Nurse Academy"}</span>
          <h2 className="section-title">{ar ? "تعلّم في بيئة تحترم خصوصية حسابك" : "Learn in a space that respects your account privacy"}</h2>
          <div className="value-grid">
            <div className="value-card"><span className="value-icon">01</span><h3>{ar ? "دورات منشورة" : "Published courses"}</h3><p>{ar ? "اعرض فقط المحتوى الذي نشره أصحابه فعلًا." : "Browse content that its owners have actually published."}</p></div>
            <div className="value-card"><span className="value-icon">02</span><h3>{ar ? "مساحة شخصية" : "Personal workspace"}</h3><p>{ar ? "تظهر سجلات التعلّم المرتبطة بحسابك فقط بعد تسجيل الدخول." : "Your learning records appear only in your signed-in workspace."}</p></div>
            <div className="value-card"><span className="value-icon">03</span><h3>{ar ? "بيانات واضحة" : "Honest data"}</h3><p>{ar ? "عند غياب البيانات، نوضح ذلك بدلًا من إنشاء سجلات تجريبية." : "When records are unavailable, we say so instead of inventing them."}</p></div>
          </div>
        </div>
      </section>
    </>
  );
}
