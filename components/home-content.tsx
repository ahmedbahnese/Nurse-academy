"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useLanguage } from "@/components/language-provider";
import { ManagedCourseCard } from "@/components/managed-course-card";
import type { ManagedCourse } from "@/lib/supabase/types";
import type { FeaturedAcademy } from "@/app/page";
import { CmsSections } from "@/components/cms-sections";
import { DEFAULT_SITE_SETTINGS, type SiteSettings } from "@/lib/site-settings";

export function HomeContent({
  managedCourses,
  coursesLoadError,
  publishedCourseCount = null,
  publishedAcademyCount = null,
  academiesLoadError = false,
  featuredAcademies = [],
  hero = DEFAULT_SITE_SETTINGS.hero,
  sections = []
}: {
  managedCourses: ManagedCourse[];
  coursesLoadError: boolean;
  /** Exact live count of published courses, or null when the count query failed. */
  publishedCourseCount?: number | null;
  /** Live count of public academies, or null when the query failed. */
  publishedAcademyCount?: number | null;
  academiesLoadError?: boolean;
  featuredAcademies?: FeaturedAcademy[];
  /** Website CMS hero (Batch 19); defaults = pre-CMS hero text. */
  hero?: SiteSettings["hero"];
  /** Website CMS homepage sections; empty = current homepage only. */
  sections?: SiteSettings["sections"];
}) {
  const { locale } = useLanguage();
  const router = useRouter();
  const ar = locale === "ar";
  const [query, setQuery] = useState("");
  // Stats are shown ONLY when both counts loaded successfully and at
  // least one of them is above zero. With 0 courses the honest state is
  // the invitation in the empty state below — never invented numbers.
  const showStats =
    !coursesLoadError &&
    !academiesLoadError &&
    publishedCourseCount !== null &&
    publishedAcademyCount !== null &&
    publishedCourseCount + publishedAcademyCount > 0;

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    router.push(`/catalog${query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ""}`);
  }

  return (
    <>
      <section className="hero hero-unified">
        <div className="container hero-layout">
          <div>
            <span className="eyebrow"><span className="eyebrow-dot" />{ar ? hero.eyebrowAr : hero.eyebrowEn}</span>
            <h1>{ar ? hero.titleAr : hero.titleEn}</h1>
            <p className="hero-copy">{ar ? hero.bodyAr : hero.bodyEn}</p>
            <form className="search-box" onSubmit={search} role="search">
              <span className="search-icon" aria-hidden="true">⌕</span>
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={ar ? "ابحث في الدورات المنشورة" : "Search published courses"} aria-label={ar ? "البحث عن الدورات المنشورة" : "Search published courses"} />
              <button className="button button-primary button-small" type="submit">{ar ? "ابحث" : "Search"}</button>
            </form>
            <div className="hero-actions">
              <Link href={hero.primaryUrl} className="button button-primary">{ar ? hero.primaryLabelAr : hero.primaryLabelEn}</Link>
              <Link href={hero.secondaryUrl} className="button button-secondary">{ar ? hero.secondaryLabelAr : hero.secondaryLabelEn}</Link>
            </div>
          </div>
          <div className="hero-visual" aria-hidden={hero.imageUrl ? undefined : "true"}>
            {hero.imageUrl ? (
              // CMS hero image (sanitized URL).
              // eslint-disable-next-line @next/next/no-img-element
              <img className="hero-cms-image" src={hero.imageUrl} alt={ar ? hero.titleAr : hero.titleEn} />
            ) : (
              <div className="student-hero-art"><div className="student-art-orbit" /><div className="student-art-book"><span /><span /><span /></div><div className="student-art-pencil" /><div className="student-art-plus">+</div><div className="student-art-spark">✦</div></div>
            )}
          </div>
        </div>
      </section>

      <CmsSections sections={sections} />

      {showStats && (
        <section className="section-tight" aria-label={ar ? "أرقام فعلية من المنصة" : "Real platform numbers"}>
          <div className="container">
            <div className="value-grid">
              <div className="value-card value-lavender"><span className="value-icon">{publishedCourseCount}</span><h3>{ar ? "دورة منشورة" : "Published courses"}</h3><p>{ar ? "دورات منشورة فعليًا ويمكن التسجيل فيها مجانًا." : "Courses actually published and free to enroll in."}</p></div>
              <div className="value-card value-mint"><span className="value-icon">{publishedAcademyCount}</span><h3>{ar ? "أكاديمية عامة" : "Public academies"}</h3><p>{ar ? "ملفات أكاديميات عامة منشورة على المنصة." : "Public academy profiles published on the platform."}</p></div>
              <div className="value-card value-yellow"><span className="value-icon">0</span><h3>{ar ? "رسوم" : "Fees"}</h3><p>{ar ? "كل الدورات مجانية؛ لا توجد مدفوعات في Nurse Academy." : "Every course is free; there are no payments in Nurse Academy."}</p></div>
            </div>
          </div>
        </section>
      )}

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
            <div className="empty-state"><h2>{ar ? "لا توجد دورات منشورة حاليًا" : "No courses published yet"}</h2><p>{ar ? "ستظهر الدورات هنا بعد نشرها فعليًا. لا نعرض بطاقات أو سجلات افتراضية." : "Courses will appear here after they are actually published. No fictional cards or records are shown."}</p><p>{ar ? "يمكنك في هذه الأثناء استكشاف المنصة أو إنشاء حساب مجاني ليصلك جديد الدورات." : "Meanwhile you can explore the platform or create a free account to follow new courses."}</p><div className="hero-actions" style={{ justifyContent: "center" }}><Link href="/catalog" className="button button-primary">{ar ? "استكشف الكتالوج" : "Explore the catalog"}</Link><Link href="/signup" className="button button-secondary">{ar ? "إنشاء حساب مجاني" : "Create a free account"}</Link></div></div>
          )}
        </div>
      </section>

      {featuredAcademies.length > 0 && (
        <section className="section-tight">
          <div className="container">
            <div className="section-head">
              <div><span className="section-kicker">{ar ? "شركاء التعليم" : "Learning partners"}</span><h2 className="section-title">{ar ? "أكاديميات منشورة" : "Published academies"}</h2><p className="section-copy">{ar ? "ملفات أكاديميات عامة منشورة فعليًا على المنصة." : "Public academy profiles actually published on the platform."}</p></div>
              <Link className="text-link" href="/academies">{ar ? "عرض الدليل ←" : "Browse the directory →"}</Link>
            </div>
            <div className="directory-grid">
              {featuredAcademies.map((academy) => {
                const name = ar ? (academy.name_ar || academy.name_en) : (academy.name_en || academy.name_ar);
                const description = ar ? (academy.description_ar || academy.description_en) : (academy.description_en || academy.description_ar);
                return (
                  <article className="directory-card" key={academy.id}>
                    <span className="directory-avatar" aria-hidden="true">{name.trim().charAt(0) || "N"}</span>
                    <div>
                      <h3><Link href={`/academies/${academy.slug}`}>{name}</Link></h3>
                      <p>{description || (ar ? "ملف أكاديمية عام في Nurse Academy." : "A public academy profile on Nurse Academy.")}</p>
                      <div className="directory-meta"><Link className="course-open" href={`/academies/${academy.slug}`}>{ar ? "عرض الملف ←" : "View profile →"}</Link></div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>
      )}

      <section className="section-tight">
        <div className="container soft-panel">
          <span className="section-kicker">{ar ? "استكشف المنصة" : "Explore the platform"}</span>
          <h2 className="section-title">{ar ? "كل ما تحتاجه للبدء" : "Everything you need to start"}</h2>
          <div className="value-grid">
            <div className="value-card value-lavender"><span className="value-icon">؟</span><h3>{ar ? "كيف أبدأ؟" : "How do I start?"}</h3><p>{ar ? "أنشئ حسابًا مجانيًا، ثم سجّل في دورة منشورة وابدأ دروسها." : "Create a free account, enroll in a published course, and start its lessons."}</p><p><Link className="text-link" href="/help">{ar ? "مركز المساعدة ←" : "Help center →"}</Link></p></div>
            <div className="value-card value-mint"><span className="value-icon">✓</span><h3>{ar ? "الشهادات" : "Certificates"}</h3><p>{ar ? "تُصدر الشهادة عند اجتياز الامتحان وإكمال دروس الدورة، ويمكن التحقق منها علنًا." : "A certificate is issued on passing the exam and completing the course lessons, and it can be verified publicly."}</p><p><Link className="text-link" href="/faq">{ar ? "الأسئلة الشائعة ←" : "FAQ →"}</Link></p></div>
            <div className="value-card value-yellow"><span className="value-icon">✎</span><h3>{ar ? "تواصل معنا" : "Contact us"}</h3><p>{ar ? "سؤال أو اقتراح أو مشكلة تقنية؟ راسلنا عبر نموذج التواصل وسيقرأ فريق الإدارة رسالتك." : "A question, suggestion, or technical issue? Send it through the contact form and the admin team will read it."}</p><p><Link className="text-link" href="/contact">{ar ? "نموذج التواصل ←" : "Contact form →"}</Link></p></div>
          </div>
          <div className="hero-actions"><Link href="/about" className="button button-secondary">{ar ? "تعرّف على المنصة" : "About the platform"}</Link><Link href="/instructors" className="button button-secondary">{ar ? "دليل المدرسين" : "Instructor directory"}</Link></div>
        </div>
      </section>
    </>
  );
}
