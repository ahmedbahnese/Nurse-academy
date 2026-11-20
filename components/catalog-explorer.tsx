"use client";

import { useMemo, useState } from "react";
import { courses, demoCategories, demoLevels } from "@/lib/demo-data";
import { useLanguage } from "@/components/language-provider";
import { CourseCard } from "@/components/course-card";

export function CatalogExplorer({ initialQuery = "" }: { initialQuery?: string }) {
  const { locale } = useLanguage();
  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState(demoCategories[0]);
  const [level, setLevel] = useState(demoLevels[0]);

  const filtered = useMemo(() => courses.filter((course) => {
    const terms = `${course.title.ar} ${course.title.en} ${course.description.ar} ${course.description.en} ${course.instructor.ar} ${course.instructor.en} ${course.academy.ar} ${course.academy.en}`.toLocaleLowerCase();
    const matchesText = terms.includes(query.trim().toLocaleLowerCase());
    const matchesCategory = category === demoCategories[0] || course.category.ar === category.ar;
    const matchesLevel = level === demoLevels[0] || course.level.ar === level.ar;
    return matchesText && matchesCategory && matchesLevel;
  }), [query, category, level]);

  return (
    <section className="section">
      <div className="container">
        <div className="demo-banner">
          <span className="demo-icon" aria-hidden="true">i</span>
          <span>
            <strong>{locale === "ar" ? "بيانات تجريبية" : "Sample data"}</strong>
            {locale === "ar"
              ? "جميع الدورات في هذا الفهرس توضيحية. لا يوجد بيع أو تسجيل حقيقي."
              : "All courses in this catalog are illustrative. There is no real purchase or enrollment."}
          </span>
        </div>
        <div className="search-box" style={{ marginTop: 22 }}>
          <span className="search-icon" aria-hidden="true">⌕</span>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={locale === "ar" ? "ابحث بالعنوان أو الموضوع أو الجهة" : "Search by title, topic, or provider"}
            aria-label={locale === "ar" ? "بحث الدورات" : "Search courses"}
          />
        </div>
        <div className="catalog-filters">
          <div className="catalog-filter-group">
            <span id="category-filter-label" className="catalog-filter-label">
              {locale === "ar" ? "التصنيف" : "Category"}
            </span>
            <div className="category-row" role="group" aria-labelledby="category-filter-label">
              {demoCategories.map((item) => (
                <button
                  key={item.en}
                  className={`category-pill${category.en === item.en ? " is-active" : ""}`}
                  type="button"
                  aria-pressed={category.en === item.en}
                  onClick={() => setCategory(item)}
                >
                  {item[locale]}
                </button>
              ))}
            </div>
          </div>
          <div className="catalog-filter-group">
            <span id="level-filter-label" className="catalog-filter-label">
              {locale === "ar" ? "المستوى" : "Level"}
            </span>
            <div className="category-row" role="group" aria-labelledby="level-filter-label">
              {demoLevels.map((item) => (
                <button
                  key={item.en}
                  className={`category-pill${level.en === item.en ? " is-active" : ""}`}
                  type="button"
                  aria-pressed={level.en === item.en}
                  onClick={() => setLevel(item)}
                >
                  {item[locale]}
                </button>
              ))}
            </div>
          </div>
        </div>
        {filtered.length > 0 ? (
          <div className="course-grid">{filtered.map((course) => <CourseCard key={course.slug} course={course} />)}</div>
        ) : (
          <div className="empty-state">
            <h2>{locale === "ar" ? "لا توجد نتائج مطابقة" : "No matching courses"}</h2>
            <p>{locale === "ar" ? "جرّب كلمة بحث أو تصنيفًا آخر." : "Try another search term, category, or level."}</p>
          </div>
        )}
      </div>
    </section>
  );
}
