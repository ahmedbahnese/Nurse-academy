"use client";

import { useMemo, useState } from "react";
import { courses, demoCategories, demoLevels, type Localized } from "@/lib/demo-data";
import { useLanguage } from "@/components/language-provider";
import { CourseCard } from "@/components/course-card";
import { ManagedCourseCard } from "@/components/managed-course-card";
import type { ManagedCourse } from "@/lib/supabase/types";

export function CatalogExplorer({ initialQuery = "", managedCourses = [], coursesLoadError = false }: { initialQuery?: string; managedCourses?: ManagedCourse[]; coursesLoadError?: boolean }) {
  const { locale } = useLanguage();
  const [query, setQuery] = useState(initialQuery);
  const [categoryKey, setCategoryKey] = useState("all");
  const [levelKey, setLevelKey] = useState("all");

  const categoryOptions = useMemo(() => {
    const values = new Map<string, Localized>();
    for (const item of demoCategories.slice(1)) values.set(item.en, item);
    for (const course of managedCourses) {
      const ar = course.category_ar.trim();
      const en = course.category_en.trim();
      if (ar || en) values.set(en || ar, { ar: ar || en, en: en || ar });
    }
    return [{ ar: "الكل", en: "All" }, ...values.values()];
  }, [managedCourses]);
  const levelOptions = useMemo(() => {
    const values = new Map<string, Localized>();
    for (const item of demoLevels.slice(1)) values.set(item.en, item);
    for (const course of managedCourses) {
      const ar = course.level_ar.trim();
      const en = course.level_en.trim();
      if (ar || en) values.set(en || ar, { ar: ar || en, en: en || ar });
    }
    return [{ ar: "كل المستويات", en: "All levels" }, ...values.values()];
  }, [managedCourses]);

  const visibleDemo = useMemo(() => courses.filter((course) => !managedCourses.some((managed) => managed.slug === course.slug)), [managedCourses]);
  const filtered = useMemo(() => visibleDemo.filter((course) => {
    const terms = `${course.title.ar} ${course.title.en} ${course.description.ar} ${course.description.en} ${course.instructor.ar} ${course.instructor.en} ${course.academy.ar} ${course.academy.en}`.toLocaleLowerCase();
    return terms.includes(query.trim().toLocaleLowerCase()) && (categoryKey === "all" || course.category.en === categoryKey) && (levelKey === "all" || course.level.en === levelKey);
  }), [visibleDemo, query, categoryKey, levelKey]);
  const filteredManaged = useMemo(() => managedCourses.filter((course) => {
    const terms = `${course.title_ar} ${course.title_en} ${course.description_ar} ${course.description_en} ${course.category_ar} ${course.category_en} ${course.level_ar} ${course.level_en}`.toLocaleLowerCase();
    const courseCategory = course.category_en || course.category_ar;
    const courseLevel = course.level_en || course.level_ar;
    return terms.includes(query.trim().toLocaleLowerCase()) && (categoryKey === "all" || courseCategory === categoryKey) && (levelKey === "all" || courseLevel === levelKey);
  }), [managedCourses, query, categoryKey, levelKey]);
  const localeCopy = locale === "ar";
  const hasResults = filtered.length + filteredManaged.length > 0;

  return (
    <section className="section">
      <div className="container">
        {coursesLoadError && <div className="data-status data-status-error" role="alert">{localeCopy ? "تعذر تحميل الدورات المنشورة الآن. بطاقات العينات أدناه توضيحية فقط." : "Published courses could not be loaded. Sample cards below are illustrative only."}</div>}
        <div className="demo-banner"><span className="demo-icon" aria-hidden="true">i</span><span><strong>{localeCopy ? "تمييز المحتوى" : "Content labels"}{" "}</strong>{localeCopy ? "تُوسم عينات العرض بأنها تجريبية، أما الدورات المنشورة فتأتي من قاعدة البيانات." : "Sample entries are labeled as demos; published courses are loaded from the database."}</span></div>
        <div className="search-box" style={{ marginTop: 22 }}><span className="search-icon" aria-hidden="true">⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={localeCopy ? "ابحث بالعنوان أو الموضوع" : "Search by title or topic"} aria-label={localeCopy ? "بحث الدورات" : "Search courses"} /></div>
        <div className="catalog-filters">
          <FilterGroup id="category-filter" label={localeCopy ? "التصنيف" : "Category"} items={categoryOptions} value={categoryKey} onChange={setCategoryKey} />
          <FilterGroup id="level-filter" label={localeCopy ? "المستوى" : "Level"} items={levelOptions} value={levelKey} onChange={setLevelKey} />
        </div>
        {filteredManaged.length > 0 && <section className="catalog-results" aria-labelledby="published-results-title">
          <div className="catalog-results-heading"><div><span className="section-kicker">{localeCopy ? "من قاعدة البيانات" : "From the database"}</span><h2 id="published-results-title">{localeCopy ? "الدورات المنشورة" : "Published courses"}</h2></div><span className="count-pill">{filteredManaged.length}</span></div>
          <div className="course-grid">{filteredManaged.map((course) => <ManagedCourseCard key={`db-${course.id}`} course={course} locale={locale} />)}</div>
        </section>}
        {filtered.length > 0 && <section className="catalog-results" aria-labelledby="sample-results-title">
          <div className="catalog-results-heading"><div><span className="section-kicker">{localeCopy ? "أمثلة الواجهة" : "Interface previews"}</span><h2 id="sample-results-title">{localeCopy ? "بطاقات تجريبية" : "Demo cards"}</h2></div><span className="sample-course-badge">{localeCopy ? "تجريبي" : "Demo"}</span></div>
          <div className="course-grid">{filtered.map((course) => <CourseCard key={`demo-${course.slug}`} course={course} />)}</div>
        </section>}
        {!hasResults && <div className="empty-state"><h2>{localeCopy ? "لا توجد نتائج مطابقة" : "No matching courses"}</h2><p>{localeCopy ? "جرّب كلمة بحث أو تصنيفًا آخر." : "Try another search term, category, or level."}</p></div>}
      </div>
    </section>
  );
}

function FilterGroup({ id, label, items, value, onChange }: { id: string; label: string; items: Localized[]; value: string; onChange: (value: string) => void }) {
  const { locale } = useLanguage();
  const allKey = id.startsWith("category") ? "all" : "all";
  return <div className="catalog-filter-group"><span id={`${id}-label`} className="catalog-filter-label">{label}</span><div className="category-row" role="group" aria-labelledby={`${id}-label`}>
    {items.map((item, index) => {
      const key = index === 0 ? allKey : item.en;
      return <button key={`${id}-${key}`} className={`category-pill${value === key ? " is-active" : ""}`} type="button" aria-pressed={value === key} onClick={() => onChange(key)}>{item[locale]}</button>;
    })}
  </div></div>;
}
