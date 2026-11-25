"use client";

import { useMemo, useState } from "react";
import { useLanguage } from "@/components/language-provider";
import { ManagedCourseCard } from "@/components/managed-course-card";
import type { ManagedCourse } from "@/lib/supabase/types";

type Localized = { ar: string; en: string };

export function CatalogExplorer({ initialQuery = "", managedCourses = [], coursesLoadError = false }: { initialQuery?: string; managedCourses?: ManagedCourse[]; coursesLoadError?: boolean }) {
  const { locale } = useLanguage();
  const [query, setQuery] = useState(initialQuery);
  const [categoryKey, setCategoryKey] = useState("all");
  const [levelKey, setLevelKey] = useState("all");
  const ar = locale === "ar";

  const categoryOptions = useMemo(() => {
    const values = new Map<string, Localized>();
    for (const course of managedCourses) {
      const arValue = course.category_ar.trim();
      const enValue = course.category_en.trim();
      const key = enValue || arValue;
      if (key) values.set(key, { ar: arValue || enValue, en: enValue || arValue });
    }
    return [{ ar: "الكل", en: "All" }, ...values.values()];
  }, [managedCourses]);
  const levelOptions = useMemo(() => {
    const values = new Map<string, Localized>();
    for (const course of managedCourses) {
      const arValue = course.level_ar.trim();
      const enValue = course.level_en.trim();
      const key = enValue || arValue;
      if (key) values.set(key, { ar: arValue || enValue, en: enValue || arValue });
    }
    return [{ ar: "كل المستويات", en: "All levels" }, ...values.values()];
  }, [managedCourses]);

  const filteredCourses = useMemo(() => managedCourses.filter((course) => {
    const terms = `${course.title_ar} ${course.title_en} ${course.description_ar} ${course.description_en} ${course.category_ar} ${course.category_en} ${course.level_ar} ${course.level_en}`.toLocaleLowerCase(ar ? "ar" : "en");
    const category = course.category_en || course.category_ar;
    const level = course.level_en || course.level_ar;
    return terms.includes(query.trim().toLocaleLowerCase(ar ? "ar" : "en"))
      && (categoryKey === "all" || category === categoryKey)
      && (levelKey === "all" || level === levelKey);
  }), [managedCourses, query, categoryKey, levelKey, ar]);

  return (
    <section className="section">
      <div className="container">
        {coursesLoadError && <div className="data-status data-status-error" role="alert">{ar ? "تعذر تحميل الدورات المنشورة الآن. لم تُستبدل ببيانات تجريبية." : "Published courses could not be loaded. No sample data was substituted."}</div>}
        <label className="search-box catalog-search"><span className="search-icon" aria-hidden="true">⌕</span><span className="sr-only">{ar ? "بحث الدورات المنشورة" : "Search published courses"}</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={ar ? "ابحث بالعنوان أو الموضوع" : "Search by title or topic"} /></label>
        <div className="catalog-filters">
          <FilterGroup id="category-filter" label={ar ? "التصنيف" : "Category"} items={categoryOptions} value={categoryKey} onChange={setCategoryKey} />
          <FilterGroup id="level-filter" label={ar ? "المستوى" : "Level"} items={levelOptions} value={levelKey} onChange={setLevelKey} />
        </div>
        {filteredCourses.length > 0 ? (
          <section className="catalog-results" aria-labelledby="published-results-title">
            <div className="catalog-results-heading"><div><span className="section-kicker">{ar ? "من قاعدة البيانات" : "From the database"}</span><h2 id="published-results-title">{ar ? "الدورات المنشورة" : "Published courses"}</h2></div><span className="count-pill">{filteredCourses.length}</span></div>
            <div className="course-grid">{filteredCourses.map((course) => <ManagedCourseCard key={course.id} course={course} locale={locale} />)}</div>
          </section>
        ) : (
          <div className="empty-state"><h2>{coursesLoadError ? (ar ? "تعذر عرض الدورات" : "Courses are unavailable") : managedCourses.length ? (ar ? "لا توجد نتائج مطابقة" : "No matching courses") : (ar ? "لا توجد دورات منشورة بعد" : "No published courses yet")}</h2><p>{coursesLoadError ? (ar ? "حاول مرة أخرى لاحقًا. لم نعرض أي سجلات بديلة." : "Please try again later. No substitute records were shown.") : managedCourses.length ? (ar ? "غيّر كلمات البحث أو عوامل التصفية." : "Adjust the search term or filters.") : (ar ? "سيظهر هنا المحتوى بعد نشر دورات فعلية." : "Published course records will appear here when available.")}</p></div>
        )}
      </div>
    </section>
  );
}

function FilterGroup({ id, label, items, value, onChange }: { id: string; label: string; items: Localized[]; value: string; onChange: (value: string) => void }) {
  const { locale } = useLanguage();
  return <div className="catalog-filter-group"><span id={`${id}-label`} className="catalog-filter-label">{label}</span><div className="category-row" role="group" aria-labelledby={`${id}-label`}>
    {items.map((item, index) => {
      const key = index === 0 ? "all" : item.en;
      return <button key={`${id}-${key}`} className={`category-pill${value === key ? " is-active" : ""}`} type="button" aria-pressed={value === key} onClick={() => onChange(key)}>{item[locale]}</button>;
    })}
  </div></div>;
}
