"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { courses } from "@/lib/demo-data";
import { useLanguage } from "@/components/language-provider";
import { CourseCard } from "@/components/course-card";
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
            <span className="eyebrow"><span className="eyebrow-dot" />{ar ? "تعلّم تمريضي من جهات متعددة" : "Nursing learning from multiple providers"}</span>
            <h1>{ar ? "مساحة واحدة لاكتشاف تعليم تمريضي متنوع" : "One place to explore nursing education"}</h1>
            <p className="hero-copy">{ar ? "تصفّح دورات وأكاديميات ومدرسين في سوق تعليمي مصمم لربط المتعلمين بخبرات تعليمية متنوعة." : "Explore courses, academies, and instructors in a learning marketplace designed to connect learners with diverse educational experiences."}</p>
            <form className="search-box" onSubmit={search} role="search">
              <span className="search-icon" aria-hidden="true">⌕</span>
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={ar ? "ابحث عن دورة أو موضوع" : "Search courses or topics"} aria-label={ar ? "البحث عن الدورات" : "Search courses"} />
              <button className="button button-primary button-small" type="submit">{ar ? "ابحث" : "Search"}</button>
            </form>
            <div className="hero-actions">
              <Link href="/catalog" className="button button-primary">{ar ? "استكشف الدورات" : "Explore courses"}</Link>
              <Link href="/join" className="button button-secondary">{ar ? "للمدرسين والأكاديميات" : "For instructors and academies"}</Link>
            </div>
            <p className="hero-note"><span className="demo-icon">i</span>{ar ? "تسجيل الطلاب متاح. عينات السوق تجريبية، ولا تتوفر عمليات شراء." : "Student accounts are available. Marketplace samples are demos; purchases are not offered."}</p>
          </div>
          <div className="hero-visual" aria-hidden="true">
            <div className="hero-card">
              <div className="hero-card-top"><span className="lesson-chip">{ar ? "مسار تعليمي" : "Learning path"}</span><span className="course-meta">{ar ? "معاينة" : "Preview"}</span></div>
              <div className="hero-card-title">{ar ? "من الفكرة إلى مسار تعلّم" : "From idea to learning path"}</div>
              <div className="hero-card-sub">{ar ? "مثال مبسط على بنية دورة تعليمية" : "A sample structure for a learning course"}</div>
              <div className="path-list">
                {[ar ? "ابدأ بالتعرّف على المقرر" : "Start with the course overview", ar ? "استكشف الوحدات والموارد" : "Explore modules and resources", ar ? "راجع المفاهيم بنشاط قصير" : "Review concepts in a short activity"].map((item, index) => (
                  <div key={item}><div className="path-row"><span className="path-node">0{index + 1}</span><span className="path-text">{item}</span></div>{index < 2 && <div className="path-line" />}</div>
                ))}
              </div>
              <span className="demo-stamp">{ar ? "بيانات توضيحية" : "Sample data"}</span>
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          {coursesLoadError && <div className="data-status data-status-error" role="alert">{ar ? "تعذر تحميل الدورات المنشورة الآن. العينات المعروضة أدناه توضيحية فقط." : "Published courses could not be loaded. Any sample cards below are illustrative only."}</div>}
          {managedCourses.length > 0 ? (
            <>
              <div className="section-head">
                <div><span className="section-kicker">{ar ? "من قاعدة البيانات" : "From the database"}</span><h2 className="section-title">{ar ? "أحدث الدورات المنشورة" : "Latest published courses"}</h2><p className="section-copy">{ar ? "أحدث الدورات المنشورة في كتالوج Nurse Academy." : "The latest courses published in the Nurse Academy catalog."}</p></div>
                <Link className="text-link" href="/catalog">{ar ? "عرض كل الدورات ←" : "Browse all courses →"}</Link>
              </div>
              <div className="course-grid">{managedCourses.map((course) => <ManagedCourseCard key={course.id} course={course} locale={locale} />)}</div>
            </>
          ) : !coursesLoadError ? (
            <div className="data-status" role="status">{ar ? "لا توجد دورات منشورة بعد. يمكنك معاينة طريقة العرض أدناه؛ جميع البطاقات التجريبية موسومة بوضوح." : "There are no published courses yet. Preview the layout below; all demo cards are clearly labeled."}</div>
          ) : null}

          <div className="demo-banner" style={{ marginTop: 20 }}><span className="demo-icon" aria-hidden="true">i</span><span><strong>{ar ? "عينات توضيحية" : "Illustrative samples"}</strong>{ar ? "البطاقات التالية أمثلة على تصميم السوق، وليست دورات منشورة أو معتمدة." : "The cards below demonstrate the marketplace design; they are not published or accredited courses."}</span></div>
          <div className="section-head" style={{ marginTop: 38 }}>
            <div><span className="section-kicker">{ar ? "معاينة الواجهة" : "Interface preview"}</span><h2 className="section-title">{ar ? "أمثلة على بطاقات الدورات" : "Sample course cards"}</h2><p className="section-copy">{ar ? "توضح طريقة عرض محتوى الدورة والمدرس والجهة الناشرة." : "A preview of how course, instructor, and publisher details are arranged."}</p></div>
            <Link className="text-link" href="/catalog">{ar ? "عرض الكتالوج ←" : "View catalog →"}</Link>
          </div>
          <div className="course-grid">{courses.slice(0, 3).map((course) => <CourseCard key={course.slug} course={course} />)}</div>
        </div>
      </section>

      <section className="section-tight">
        <div className="container soft-panel">
          <span className="section-kicker">{ar ? "مصمم لسوق متعدد الجهات" : "Designed for a multi-provider marketplace"}</span>
          <h2 className="section-title">{ar ? "تعلّم، وعرّف بخبرتك، وابنِ مجتمعًا تعليميًا" : "Learn, share your expertise, and build a learning community"}</h2>
          <div className="value-grid">
            <div className="value-card"><span className="value-icon">↗</span><h3>{ar ? "اكتشف" : "Discover"}</h3><p>{ar ? "تعرّف على الدورات المنشورة أو استكشف نماذج العرض التجريبية." : "Find published courses or explore clearly labeled previews."}</p></div>
            <div className="value-card"><span className="value-icon">N</span><h3>{ar ? "تعرّف على المدرسين" : "Meet instructors"}</h3><p>{ar ? "استكشف ملفات تعريف توضيحية ومحتوى مرتبطًا بها." : "Explore sample instructor profiles and their courses."}</p></div>
            <div className="value-card"><span className="value-icon">＋</span><h3>{ar ? "انضم إلى السوق" : "Join the marketplace"}</h3><p>{ar ? "شاهد تصوّرًا مبكرًا لمسار المدرس أو الأكاديمية." : "Preview an early concept for instructors and academies."}</p></div>
          </div>
          <div style={{ marginTop: 23 }}><Link href="/join" className="button button-primary">{ar ? "استكشف تجربة الانضمام" : "Explore the joining flow"}</Link></div>
        </div>
      </section>
    </>
  );
}
