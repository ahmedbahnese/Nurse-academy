"use client";

import { useMemo, useState } from "react";
import { useLanguage } from "@/components/language-provider";
import { ManagedCourseCard } from "@/components/managed-course-card";
import type { ManagedCourse } from "@/lib/supabase/types";

type Localized = { ar: string; en: string };

export function CatalogExplorer({ managedCourses = [], coursesLoadError = false }: { managedCourses?: ManagedCourse[]; coursesLoadError?: boolean }) {
  const { locale } = useLanguage();
  // The initial search text comes from ?q= in the URL, read in the state
  // initializer (client only) so the catalog page itself can stay a cached
  // (ISR) page: useSearchParams() suspends during static prerendering and
  // stalled the build past 60s, and setState-in-effect trips the linter.
  const [query, setQuery] = useState(
    () => (typeof window === "undefined" ? "" : new URLSearchParams(window.location.search).get("q") ?? "")
  );
  const [categoryKey, setCategoryKey] = useState("all");
  const [levelKey, setLevelKey] = useState("all");
  // Newest first by default; title sort is locale-aware.
  const [sortKey, setSortKey] = useState<"newest" | "oldest" | "title">("newest");
  const ar = locale === "ar";
  const filtersActive = query.trim() !== "" || categoryKey !== "all" || levelKey !== "all" || sortKey !== "newest";

  function clearFilters() {
    setQuery("");
    setCategoryKey("all");
    setLevelKey("all");
    setSortKey("newest");
  }

  const categoryOptions = useMemo(() => {
    const values = new Map<string, Localized>();
    for (const course of managedCourses) {
      const arValue = (course.category_ar ?? "").trim();
      const enValue = (course.category_en ?? "").trim();
      const key = enValue || arValue;
      if (key) values.set(key, { ar: arValue || enValue, en: enValue || arValue });
    }
    return [{ ar: "الكل", en: "All" }, ...values.values()];
  }, [managedCourses]);
  const levelOptions = useMemo(() => {
    const values = new Map<string, Localized>();
    for (const course of managedCourses) {
      const arValue = (course.level_ar ?? "").trim();
      const enValue = (course.level_en ?? "").trim();
      const key = enValue || arValue;
      if (key) values.set(key, { ar: arValue || enValue, en: enValue || arValue });
    }
    return [{ ar: "كل المستويات", en: "All levels" }, ...values.values()];
  }, [managedCourses]);

  const filteredCourses = useMemo(() => {
    const term = query.trim().toLocaleLowerCase(ar ? "ar" : "en");
    const list = managedCourses.filter((course) => {
      const terms = `${course.title_ar} ${course.title_en} ${course.description_ar} ${course.description_en} ${course.category_ar} ${course.category_en} ${course.level_ar} ${course.level_en}`.toLocaleLowerCase(ar ? "ar" : "en");
      const category = course.category_en || course.category_ar;
      const level = course.level_en || course.level_ar;
      return terms.includes(term)
        && (categoryKey === "all" || category === categoryKey)
        && (levelKey === "all" || level === levelKey);
    });
    const titleOf = (course: ManagedCourse) => (ar ? course.title_ar || course.title_en : course.title_en || course.title_ar);
    if (sortKey === "title") list.sort((a, b) => titleOf(a).localeCompare(titleOf(b), ar ? "ar" : "en"));
    else if (sortKey === "oldest") list.sort((a, b) => (a.created_at || "").localeCompare(b.created_at || ""));
    else list.sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""));
    return list;
  }, [managedCourses, query, categoryKey, levelKey, sortKey, ar]);

  return (
    <section className="section">
      <div className="container">
        {coursesLoadError && <div className="data-status data-status-error" role="alert">{ar ? "تعذر تحميل الدورات المنشورة الآن. لم تُستبدل ببيانات تجريبية." : "Published courses could not be loaded. No sample data was substituted."}</div>}
        <label className="search-box catalog-search"><span className="search-icon" aria-hidden="true">⌕</span><span className="sr-only">{ar ? "بحث الدورات المنشورة" : "Search published courses"}</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={ar ? "ابحث بالعنوان أو الموضوع" : "Search by title or topic"} /></label>
        <div className="catalog-filters">
          <FilterGroup id="category-filter" label={ar ? "التصنيف" : "Category"} items={categoryOptions} value={categoryKey} onChange={setCategoryKey} />
          <FilterGroup id="level-filter" label={ar ? "المستوى" : "Level"} items={levelOptions} value={levelKey} onChange={setLevelKey} />
          <div className="catalog-filter-group">
            <span id="sort-filter-label" className="catalog-filter-label">{ar ? "الترتيب" : "Sort"}</span>
            <div className="category-row" role="group" aria-labelledby="sort-filter-label">
              {([
                { key: "newest", ar: "الأحدث", en: "Newest" },
                { key: "oldest", ar: "الأقدم", en: "Oldest" },
                { key: "title", ar: "العنوان (أ–ي)", en: "Title (A–Z)" }
              ] as const).map((option) => (
                <button
                  key={option.key}
                  className={`category-pill${sortKey === option.key ? " is-active" : ""}`}
                  type="button"
                  aria-pressed={sortKey === option.key}
                  onClick={() => setSortKey(option.key)}
                >
                  {option[locale]}
                </button>
              ))}
            </div>
          </div>
          <div className="catalog-filter-group">
            <span id="status-filter-label" className="catalog-filter-label">{ar ? "الحالة" : "Status"}</span>
            <div className="category-row" role="group" aria-labelledby="status-filter-label">
              {/* Published-only is a locked filter, not a choice: the page
                  queries status = 'published' server-side, so drafts and
                  archived courses can never appear here. */}
              <span className="category-pill is-active" aria-disabled="true" title={ar ? "يعرض الكتالوج الدورات المنشورة فقط؛ المسودات والأرشيف لا تظهر علنًا أبدًا." : "The catalog shows published courses only; drafts and archived courses never appear publicly."}>
                {ar ? "منشورة فقط" : "Published only"}
              </span>
              {filtersActive && (
                <button className="category-pill" type="button" onClick={clearFilters}>
                  {ar ? "مسح عوامل التصفية ✕" : "Clear filters ✕"}
                </button>
              )}
            </div>
          </div>
        </div>
        {filteredCourses.length > 0 ? (
          <section className="catalog-results" aria-labelledby="published-results-title">
            <div className="catalog-results-heading"><div><span className="section-kicker">{ar ? "من قاعدة البيانات" : "From the database"}</span><h2 id="published-results-title">{ar ? "الدورات المنشورة" : "Published courses"}</h2></div><span className="count-pill">{filteredCourses.length}</span></div>
            <div className="course-grid">{filteredCourses.map((course) => <ManagedCourseCard key={course.id} course={course} locale={locale} />)}</div>
          </section>
        ) : (
          <div className="empty-state"><h2>{coursesLoadError ? (ar ? "تعذر عرض الدورات" : "Courses are unavailable") : managedCourses.length ? (ar ? "لا توجد نتائج مطابقة" : "No matching courses") : (ar ? "لا توجد دورات منشورة بعد" : "No published courses yet")}</h2><p>{coursesLoadError ? (ar ? "حاول مرة أخرى لاحقًا. لم نعرض أي سجلات بديلة." : "Please try again later. No substitute records were shown.") : managedCourses.length ? (ar ? "غيّر كلمات البحث أو عوامل التصفية." : "Adjust the search term or filters.") : (ar ? "سيظهر هنا المحتوى بعد نشر دورات فعلية." : "Published course records will appear here when available.")}</p>{!coursesLoadError && managedCourses.length > 0 && filtersActive && <p><button className="button button-secondary" type="button" onClick={clearFilters}>{ar ? "مسح عوامل التصفية" : "Clear filters"}</button></p>}</div>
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
