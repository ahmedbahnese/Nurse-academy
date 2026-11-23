"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { courses } from "@/lib/demo-data";
import { useLanguage } from "@/components/language-provider";
import { CourseCard } from "@/components/course-card";

export default function HomePage() {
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
            <p className="hero-note"><span className="demo-icon">i</span>{ar ? "معاينة لبيانات السوق؛ تسجيل الطلاب متاح، ولا تتوفر عمليات شراء." : "Marketplace listings include demos; student accounts are available, but purchases are not offered."}</p>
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
          <div className="demo-banner"><span className="demo-icon">i</span><span><strong>{ar ? "ما الذي تراه هنا؟" : "What is this?"}</strong>{ar ? "تتضمن واجهة السوق بيانات توضيحية؛ أسماء المدرسين والأكاديميات والدورات غير المنشورة عينات افتراضية. تسجيل حساب الطالب متاح، ولا تتضمن المنصة شراءً أو اعتمادًا تعليميًا." : "The marketplace includes illustrative data: instructor and academy names, and unpublished courses, are samples. Student accounts are available; purchases and accredited learning services are not offered."}</span></div>
          <div className="section-head" style={{ marginTop: 43 }}>
            <div><span className="section-kicker">{ar ? "ابدأ الاستكشاف" : "Start exploring"}</span><h2 className="section-title">{ar ? "دورات مختارة للمعاينة" : "Courses to preview"}</h2><p className="section-copy">{ar ? "أمثلة توضح طريقة عرض محتوى الدورة والمدرس والجهة الناشرة." : "Sample listings showing how a course, instructor, and publishing academy might appear."}</p></div>
            <Link className="text-link" href="/catalog">{ar ? "عرض كل الدورات ←" : "Browse all courses →"}</Link>
          </div>
          <div className="course-grid">{courses.slice(0, 3).map((course) => <CourseCard key={course.slug} course={course} />)}</div>
        </div>
      </section>

      <section className="section-tight">
        <div className="container soft-panel">
          <span className="section-kicker">{ar ? "مصمم لسوق متعدد الجهات" : "Designed for a multi-provider marketplace"}</span>
          <h2 className="section-title">{ar ? "تعلّم، وعرّف بخبرتك، وابنِ مجتمعًا تعليميًا" : "Learn, share your expertise, and build a learning community"}</h2>
          <div className="value-grid">
            <div className="value-card"><span className="value-icon">↗</span><h3>{ar ? "اكتشف" : "Discover"}</h3><p>{ar ? "تعرّف على دورات وأكاديميات متعددة من مكان واحد." : "Find courses and academies in one place."}</p></div>
            <div className="value-card"><span className="value-icon">N</span><h3>{ar ? "تعرّف على المدرسين" : "Meet instructors"}</h3><p>{ar ? "استكشف ملفات تعريف توضيحية ومحتوى مرتبطًا بها." : "Explore sample instructor profiles and their courses."}</p></div>
            <div className="value-card"><span className="value-icon">＋</span><h3>{ar ? "انضم إلى السوق" : "Join the marketplace"}</h3><p>{ar ? "شاهد تصوّرًا مبكرًا لمسار المدرس أو الأكاديمية." : "Preview an early concept for instructors and academies."}</p></div>
          </div>
          <div style={{ marginTop: 23 }}><Link href="/join" className="button button-primary">{ar ? "استكشف تجربة الانضمام" : "Explore the joining flow"}</Link></div>
        </div>
      </section>
    </>
  );
}
