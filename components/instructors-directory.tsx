"use client";

import Link from "next/link";
import { courses, instructors } from "@/lib/demo-data";
import { useLanguage } from "@/components/language-provider";

export function InstructorsDirectory() {
  const { locale } = useLanguage();
  const ar = locale === "ar";

  return (
    <section className="section">
      <div className="container">
        <div className="demo-banner">
          <span className="demo-icon" aria-hidden="true">i</span>
          <span>
            <strong>{ar ? "ملفات توضيحية" : "Illustrative profiles"}</strong>
            {ar ? "هذه ملفات تجريبية؛ لا توجد هوية أو مؤهلات موثقة ضمن المعاينة." : "These are sample profiles; no real identities or verified credentials are represented."}
          </span>
        </div>
        <div className="directory-grid" style={{ marginTop: 24 }}>
          {instructors.map((instructor, index) => {
            const associated = courses.filter((course) => course.instructorSlug === instructor.slug);
            return (
              <article className="directory-card" key={instructor.slug}>
                <span className="directory-avatar" aria-hidden="true">{index + 1}</span>
                <div>
                  <h2 style={{ marginTop: 3 }}><Link href={`/instructors/${instructor.slug}`}>{instructor.name[locale]}</Link></h2>
                  <p>{instructor.description[locale]}</p>
                  <div className="directory-meta">
                    <span className="meta-tag">{instructor.specialty[locale]}</span>
                    <span className="meta-tag">{ar ? "غير موثّق — نموذج" : "Unverified — sample"}</span>
                  </div>
                  <div style={{ marginTop: 14 }}>
                    <Link className="text-link" href={`/instructors/${instructor.slug}`}>
                      {ar ? `عرض الملف (${associated.length} أمثلة)` : `View profile (${associated.length} samples)`}
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
