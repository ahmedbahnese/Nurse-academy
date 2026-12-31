"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useLanguage } from "@/components/language-provider";
import { ManagedCourseCard } from "@/components/managed-course-card";
import type { CourseCardData, CategoryTile } from "@/lib/course-cards";
import { initialsOf } from "@/lib/course-cards";
import type { FeaturedAcademy } from "@/app/page";
import { CmsSections } from "@/components/cms-sections";
import { DEFAULT_SITE_SETTINGS, type SiteSettings } from "@/lib/site-settings";

/**
 * Homepage (Batch 22, Siraj-style sections on Nurse Academy identity):
 * hero with floating glass chips, real-stats strip, category tiles,
 * featured courses, why-us, academies preview, 3 steps, FAQ accordion,
 * CTA banner. Every number is a real DB count passed from the server;
 * there are NO testimonials/ratings/student counts — none exist in the
 * data, so those Siraj sections are honestly omitted. CMS hero/sections
 * still override/add as before (Batch 19).
 */
export function HomeContent({
  managedCourses,
  coursesLoadError,
  publishedCourseCount = null,
  publishedAcademyCount = null,
  academiesLoadError = false,
  featuredAcademies = [],
  categories = [],
  totalLessons = null,
  totalExams = null,
  hero = DEFAULT_SITE_SETTINGS.hero,
  sections = []
}: {
  managedCourses: CourseCardData[];
  coursesLoadError: boolean;
  publishedCourseCount?: number | null;
  publishedAcademyCount?: number | null;
  academiesLoadError?: boolean;
  featuredAcademies?: FeaturedAcademy[];
  categories?: CategoryTile[];
  totalLessons?: number | null;
  totalExams?: number | null;
  hero?: SiteSettings["hero"];
  sections?: SiteSettings["sections"];
}) {
  const { locale } = useLanguage();
  const router = useRouter();
  const ar = locale === "ar";
  const [query, setQuery] = useState("");
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const stats: Array<{ value: number; ar: string; en: string }> = [];
  if (!coursesLoadError && publishedCourseCount !== null && publishedCourseCount > 0)
    stats.push({ value: publishedCourseCount, ar: "دورة منشورة", en: "Published courses" });
  if (!coursesLoadError && totalLessons !== null && totalLessons > 0)
    stats.push({ value: totalLessons, ar: "درس", en: "Lessons" });
  if (!coursesLoadError && totalExams !== null && totalExams > 0)
    stats.push({ value: totalExams, ar: "امتحان", en: "Exams" });
  if (!academiesLoadError && publishedAcademyCount !== null && publishedAcademyCount > 0)
    stats.push({ value: publishedAcademyCount, ar: "أكاديمية عامة", en: "Public academies" });

  const chips: Array<{ icon: string; ar: string; en: string }> = [];
  if (totalLessons !== null && totalLessons > 0)
    chips.push({ icon: "▶", ar: `${totalLessons} درس فيديو وقائمة مهارات`, en: `${totalLessons} video + checklist lessons` });
  if (totalExams !== null && totalExams > 0)
    chips.push({ icon: "✓", ar: `${totalExams} امتحان بدرجة نجاح 60٪`, en: `${totalExams} exams · 60% pass mark` });
  chips.push({ icon: "✦", ar: "مجاني بالكامل — بدون مدفوعات", en: "Completely free — no payments" });

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    router.push(`/catalog${query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ""}`);
  }

  const why = [
    { icon: "▶", arT: "دروس تفاعلية", enT: "Interactive lessons", ar: "كل درس فيديو وقائمة مهارات عملية وامتحان — تتابع تقدمك بندًا بندًا.", en: "Every lesson has a video, a hands-on skills checklist, and an exam — track progress item by item." },
    { icon: "◷", arT: "تعلّم في أي وقت", enT: "Learn anytime", ar: "من الهاتف أو الكمبيوتر، ويمكن تثبيت المنصة كتطبيق على شاشتك الرئيسية.", en: "On phone or computer, and you can install the platform as an app on your home screen." },
    { icon: "✓", arT: "شهادات وتقدم حقيقي", enT: "Certificates & real progress", ar: "شهادة عند اجتياز الامتحان وإكمال الدروس، قابلة للتحقق علنًا برقمها.", en: "A certificate on passing the exam and completing lessons, publicly verifiable by its number." },
    { icon: "✦", arT: "مجاني 100٪", enT: "100% free", ar: "لا اشتراكات ولا مدفوعات ولا بوابات دفع — التسجيل والتعلم والشهادة مجانًا.", en: "No subscriptions, payments, or checkout — enrollment, learning, and certificates are free." }
  ];

  const steps = [
    { arT: "أنشئ حسابًا مجانيًا", enT: "Create a free account", ar: "بالبريد أو حساب Google في دقيقة.", en: "With email or Google in a minute." },
    { arT: "سجّل في دورة", enT: "Enroll in a course", ar: "اختر دورة منشورة وسجّل فيها مجانًا لتفتح دروسها.", en: "Pick a published course and enroll free to unlock its lessons." },
    { arT: "تعلّم واجتز واحصل على شهادتك", enT: "Learn, pass, get certified", ar: "أكمل قوائم المهارات، اجتز الامتحان، واستلم شهادتك.", en: "Complete the checklists, pass the exam, and receive your certificate." }
  ];

  const faqs = [
    { arQ: "هل الدورات مجانية فعلًا؟", enQ: "Are the courses really free?", ar: "نعم، المنصة مجانية بالكامل: لا توجد أسعار أو اشتراكات أو مدفوعات في Nurse Academy.", en: "Yes — the platform is completely free: no prices, subscriptions, or payments in Nurse Academy." },
    { arQ: "كيف أحصل على الشهادة؟", enQ: "How do I get a certificate?", ar: "أكمل دروس الدورة وقوائم مهاراتها واجتز امتحانها، وتصدر الشهادة تلقائيًا برقم يمكن التحقق منه علنًا.", en: "Complete the course lessons and checklists and pass its exam; the certificate is issued automatically with a publicly verifiable number." },
    { arQ: "ما درجة النجاح في الامتحان؟", enQ: "What is the exam pass mark?", ar: "درجة النجاح 60٪ من الدرجة، ويفتح الامتحان بعد إكمال قائمة مهارات الدرس.", en: "The pass mark is 60% of the score, and the exam unlocks after completing the lesson checklist." },
    { arQ: "هل تعمل المنصة على الهاتف؟", enQ: "Does it work on my phone?", ar: "نعم، الموقع مصمم للهاتف أولًا ويمكن تثبيته كتطبيق من زر التثبيت في الأعلى.", en: "Yes — it is designed phone-first and can be installed as an app from the install button in the header." },
    { arQ: "لماذا لا تفتح الدروس قبل التسجيل؟", enQ: "Why don't lessons open before enrollment?", ar: "قائمة الدروس ظاهرة للجميع، وفتح الدرس والامتحان يتطلب حسابًا والتسجيل المجاني في الدورة حتى يُحفظ تقدمك.", en: "The lesson list is visible to everyone; opening lessons and exams needs an account and free enrollment so your progress is saved." }
  ];

  return (
    <>
      <section className="hero hero-unified">
        <div className="container hero-layout">
          <div>
            <span className="eyebrow"><span className="eyebrow-dot" />✦ {ar ? hero.eyebrowAr : hero.eyebrowEn}</span>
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
          <div className="hero-visual">
            {hero.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img className="hero-cms-image" src={hero.imageUrl} alt={ar ? hero.titleAr : hero.titleEn} decoding="async" fetchPriority="high" />
            ) : (
              <div className="student-hero-art" aria-hidden="true"><div className="student-art-orbit" /><div className="student-art-book"><span /><span /><span /></div><div className="student-art-pencil" /><div className="student-art-plus">+</div><div className="student-art-spark">✦</div></div>
            )}
            <div className="hero-chips">
              {chips.map((chip) => (
                <span className="hero-chip" key={chip.en}><span aria-hidden="true">{chip.icon}</span>{ar ? chip.ar : chip.en}</span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {stats.length > 0 && (
        <section className="section-tight" aria-label={ar ? "أرقام فعلية من المنصة" : "Real platform numbers"}>
          <div className="container">
            <div className="stats-strip">
              {stats.map((stat) => (
                <div className="stat-item" key={stat.en}><strong>{stat.value}</strong><span>{ar ? stat.ar : stat.en}</span></div>
              ))}
              <div className="stat-item"><strong>0</strong><span>{ar ? "رسوم — كل شيء مجاني" : "Fees — everything is free"}</span></div>
            </div>
          </div>
        </section>
      )}

      <CmsSections sections={sections} />

      {categories.length > 0 && (
        <section className="section-tight">
          <div className="container">
            <div className="section-head">
              <div><span className="section-kicker">✦ {ar ? "تصفح حسب المجال" : "Browse by field"}</span><h2 className="section-title">{ar ? "التصنيفات" : "Categories"}</h2></div>
              <Link className="text-link" href="/catalog">{ar ? "كل الدورات ←" : "All courses →"}</Link>
            </div>
            <div className="category-tiles">
              {categories.map((tile, index) => (
                <Link key={tile.key} className={`category-tile tile-${index % 6}`} href={`/catalog?category=${encodeURIComponent(tile.key)}`}>
                  <span className="category-tile-icon" aria-hidden="true">{initialsOf(tile.en)}</span>
                  <strong>{ar ? tile.ar : tile.en}</strong>
                  <small>{tile.count} {ar ? "دورة منشورة" : "published courses"}</small>
                  <span className="category-tile-arrow" aria-hidden="true">{ar ? "←" : "→"}</span>
                </Link>
              ))}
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
                <div><span className="section-kicker">✦ {ar ? "محتوى متاح فعليًا" : "Available content"}</span><h2 className="section-title">{ar ? "الدورات المميزة" : "Featured courses"}</h2><p className="section-copy">{ar ? "دورات منشورة فعليًا، مرتبة بالأكثر محتوى." : "Actually published courses, ordered by most content."}</p></div>
                <Link className="text-link" href="/catalog">{ar ? "عرض الكتالوج ←" : "Browse catalog →"}</Link>
              </div>
              <div className="course-grid">{managedCourses.map((course) => <ManagedCourseCard key={course.id} course={course} locale={locale} />)}</div>
            </>
          ) : (
            <div className="empty-state"><h2>{ar ? "لا توجد دورات منشورة حاليًا" : "No courses published yet"}</h2><p>{ar ? "ستظهر الدورات هنا بعد نشرها فعليًا. لا نعرض بطاقات أو سجلات افتراضية." : "Courses will appear here after they are actually published. No fictional cards or records are shown."}</p><div className="hero-actions" style={{ justifyContent: "center" }}><Link href="/catalog" className="button button-primary">{ar ? "استكشف الكتالوج" : "Explore the catalog"}</Link><Link href="/signup" className="button button-secondary">{ar ? "إنشاء حساب مجاني" : "Create a free account"}</Link></div></div>
          )}
        </div>
      </section>

      <section className="section-tight">
        <div className="container">
          <div className="section-head"><div><span className="section-kicker">✦ Nurse Academy</span><h2 className="section-title">{ar ? "لماذا نيرس أكاديمي؟" : "Why Nurse Academy?"}</h2></div></div>
          <div className="value-grid value-grid-4">
            {why.map((item) => (
              <div className="value-card" key={item.enT}><span className="value-icon" aria-hidden="true">{item.icon}</span><h3>{ar ? item.arT : item.enT}</h3><p>{ar ? item.ar : item.en}</p></div>
            ))}
          </div>
        </div>
      </section>

      {featuredAcademies.length > 0 && (
        <section className="section-tight">
          <div className="container">
            <div className="section-head">
              <div><span className="section-kicker">✦ {ar ? "شركاء التعليم" : "Learning partners"}</span><h2 className="section-title">{ar ? "أكاديميات منشورة" : "Published academies"}</h2></div>
              <Link className="text-link" href="/academies">{ar ? "عرض الدليل ←" : "Browse the directory →"}</Link>
            </div>
            <div className="directory-grid">
              {featuredAcademies.map((academy) => {
                const name = ar ? (academy.name_ar || academy.name_en) : (academy.name_en || academy.name_ar);
                const description = ar ? (academy.description_ar || academy.description_en) : (academy.description_en || academy.description_ar);
                return (
                  <article className="directory-card" key={academy.id}>
                    <span className="directory-avatar" aria-hidden="true">{initialsOf(name)}</span>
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
        <div className="container">
          <div className="section-head"><div><span className="section-kicker">✦ {ar ? "ابدأ في ثلاث خطوات" : "Start in three steps"}</span><h2 className="section-title">{ar ? "كيف تعمل المنصة؟" : "How it works"}</h2></div></div>
          <ol className="steps-grid">
            {steps.map((step, index) => (
              <li className="step-card" key={step.enT}><span className="step-number" aria-hidden="true">{index + 1}</span><h3>{ar ? step.arT : step.enT}</h3><p>{ar ? step.ar : step.en}</p></li>
            ))}
          </ol>
        </div>
      </section>

      <section className="section-tight">
        <div className="container faq-wrap">
          <div className="section-head"><div><span className="section-kicker">✦ FAQ</span><h2 className="section-title">{ar ? "الأسئلة الشائعة" : "Frequently asked questions"}</h2></div><Link className="text-link" href="/faq">{ar ? "كل الأسئلة ←" : "All questions →"}</Link></div>
          <div className="faq-accordion">
            {faqs.map((faq, index) => (
              <div className="faq-item" key={faq.enQ}>
                <button type="button" className="faq-question" aria-expanded={openFaq === index} onClick={() => setOpenFaq(openFaq === index ? null : index)}>
                  <span>{ar ? faq.arQ : faq.enQ}</span><span aria-hidden="true">{openFaq === index ? "−" : "+"}</span>
                </button>
                {openFaq === index && <p className="faq-answer">{ar ? faq.ar : faq.en}</p>}
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section-tight">
        <div className="container">
          <div className="cta-banner">
            <span aria-hidden="true">✦</span>
            <h2>{ar ? "جاهز تبدأ رحلة تعلّم التمريض؟" : "Ready to start your nursing learning journey?"}</h2>
            <p>{ar ? "أنشئ حسابك المجاني وسجّل في أول دورة اليوم." : "Create your free account and enroll in your first course today."}</p>
            <div className="hero-actions" style={{ justifyContent: "center" }}>
              <Link href="/signup" className="button button-cta">{ar ? "إنشاء حساب مجاني" : "Create a free account"}</Link>
              <Link href="/catalog" className="button button-cta-ghost">{ar ? "تصفح الدورات" : "Browse courses"}</Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
