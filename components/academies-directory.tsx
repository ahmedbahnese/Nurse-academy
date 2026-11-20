"use client";

import Link from "next/link";
import { academies, courses } from "@/lib/demo-data";
import { useLanguage } from "@/components/language-provider";

export function AcademiesDirectory() {
  const { locale } = useLanguage();
  const ar = locale === "ar";
  return (
    <section className="section"><div className="container">
      <div className="demo-banner"><span className="demo-icon">i</span><span><strong>{ar ? "صفحات توضيحية" : "Illustrative profiles"}</strong>{ar ? "الأكاديميات والدورات أدناه بيانات افتراضية وليست جهات أو عروضًا فعلية." : "The academies and courses below are fictional samples, not real providers or offers."}</span></div>
      <div className="directory-grid" style={{ marginTop: 24 }}>
        {academies.map((academy) => {
          const academyCourses = courses.filter((course) => course.academySlug === academy.slug);
          return <article className="directory-card" key={academy.slug}>
            <span className="directory-avatar" aria-hidden="true">A</span>
            <div>
              <h2 style={{ marginTop: 3 }}><Link href={`/academies/${academy.slug}`}>{academy.name[locale]}</Link></h2>
              <p>{academy.description[locale]}</p>
              <div className="directory-meta"><span className="meta-tag">{academy.focus[locale]}</span><span className="meta-tag">{ar ? `${academyCourses.length} أمثلة دورات` : `${academyCourses.length} sample courses`}</span></div>
            </div>
          </article>;
        })}
      </div>
    </div></section>
  );
}
