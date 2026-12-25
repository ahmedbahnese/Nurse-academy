"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition, type ReactNode } from "react";
import { AccountAvatar } from "@/components/account-avatar";
import { FloatingWindow, FloatingWindowActions, FloatingWindowEmpty, FloatingWindowList, FloatingWindowRow } from "@/components/floating-window";
import { CourseTitle } from "@/components/course-title";
import { TeacherAnalytics } from "@/components/teacher-analytics";
import type { TeacherAnalyticsData } from "@/lib/instructor-analytics";
import { signOutAction } from "@/app/auth/actions";
import { updateInstructorLanguageAction } from "@/app/dashboard/instructor-actions";
import { DashboardActions } from "@/components/dashboard-controls";
import { useLanguage } from "@/components/language-provider";

export type InstructorDashboardCourse = {
  id: string;
  title_ar: string;
  title_en: string;
  slug: string;
  category_ar: string;
  category_en: string;
  level_ar: string;
  level_en: string;
  status: "draft" | "published" | "archived";
  updated_at: string;
};

type Locale = "ar" | "en";
type CourseFilter = "all" | "published" | "draft" | "archived";
type IconName = "dashboard" | "book" | "plus" | "students" | "assignment" | "exam" | "question" | "chart" | "message" | "settings" | "profile" | "search" | "globe" | "bell" | "logout" | "arrow" | "calendar" | "lock" | "close" | "check";

type Props = {
  userId: string;
  displayName: string;
  email: string;
  locale: Locale;
  courses: InstructorDashboardCourse[];
  analytics: TeacherAnalyticsData;
  loadError: boolean;
  unreadMessages: number;
  unreadNotifications: number;
  upcoming: { id: string; titleAr: string; titleEn: string; courseTitleAr: string; courseTitleEn: string; courseSlug: string; dueAt: string; submitted: boolean }[];
  upcomingError: boolean;
  countsError: boolean;
};

function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  const paths: Record<IconName, ReactNode> = {
    dashboard: <><rect x="3" y="3" width="8" height="8" rx="2" /><rect x="13" y="3" width="8" height="5" rx="2" /><rect x="13" y="10" width="8" height="11" rx="2" /><rect x="3" y="13" width="8" height="8" rx="2" /></>,
    book: <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22z" /><path d="M4 5.5v14A2.5 2.5 0 0 1 6.5 17H20M8 7h8M8 11h7" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    students: <><circle cx="9" cy="8" r="3" /><path d="M3 20c.4-3.5 2.4-5 6-5s5.6 1.5 6 5M16 5.5a3 3 0 0 1 0 5.8M18 15c1.8.7 2.8 2.3 3 5" /></>,
    assignment: <><path d="M8 4h11v17H5V7z" /><path d="M8 4V2h7v2M8 10h8M8 14h8M8 18h5" /></>,
    exam: <><path d="M5 3h14v18H5z" /><path d="m8 9 1.5 1.5L12 8M14 10h2M8 16h8" /></>,
    question: <><circle cx="12" cy="12" r="9" /><path d="M9.5 9a2.6 2.6 0 1 1 4.7 1.5c-.9 1-2.2 1.2-2.2 3M12 17.3h.01" /></>,
    chart: <><path d="M4 19V5M4 19h17" /><path d="m7 15 4-4 3 2 6-7" /><path d="M17 6h3v3" /></>,
    message: <><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H5l-2 2v-6A7.5 7.5 0 1 1 20 11.5Z" /><path d="M8 11h.01M12 11h.01M16 11h.01" /></>,
    settings: <><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.6a8 8 0 0 1-1.5.9l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.5-.9l-1.7.6-1.4-2.4 1.4-1.1a7 7 0 0 1 0-1.8l-1.4-1.1 1.4-2.4 1.7.6a8 8 0 0 1 1.5-.9l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.5.9l1.7-.6 1.4 2.4-1.4 1.1a7 7 0 0 1 0 1.8Z" /></>,
    profile: <><circle cx="12" cy="8" r="3.5" /><path d="M5 20c.6-3.4 3.2-5 7-5s6.4 1.6 7 5" /></>,
    search: <><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.5 4.5" /></>,
    globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></>,
    bell: <><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></>,
    logout: <><path d="M10 17l5-5-5-5M15 12H3" /><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" /></>,
    arrow: <><path d="M5 12h14M13 6l6 6-6 6" /></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></>,
    lock: <><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 1 1 8 0v3M12 14v3" /></>,
    close: <><path d="m6 6 12 12M18 6 6 18" /></>,
    check: <><path d="m5 12 4 4L19 6" /></>
  };
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" {...common}>{paths[name]}</svg>;
}

function statusLabel(status: InstructorDashboardCourse["status"], en: boolean) {
  if (status === "published") return en ? "Published" : "منشورة";
  if (status === "draft") return en ? "Draft" : "مسودة";
  return en ? "Archived" : "مؤرشفة";
}

function formatUpdatedAt(value: string, locale: Locale) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(locale === "ar" ? "ar" : "en", { year: "numeric", month: "short", day: "numeric" }).format(date);
}

export function InstructorDashboard({ userId, displayName, email, locale: initialLocale, courses, analytics, loadError, unreadMessages, unreadNotifications, upcoming, upcomingError, countsError }: Props) {
  const { setLocale } = useLanguage();
  const router = useRouter();
  const [locale, setLocalLocale] = useState<Locale>(initialLocale);
  // When the server-provided locale prop changes, adjust local state
  // during render (the React docs pattern for "adjusting state when a prop
  // changes") instead of syncing it in an effect.
  const [prevInitialLocale, setPrevInitialLocale] = useState<Locale>(initialLocale);
  if (initialLocale !== prevInitialLocale) {
    setPrevInitialLocale(initialLocale);
    setLocalLocale(initialLocale);
  }
  const [filter, setFilter] = useState<CourseFilter>("all");
  const [sort, setSort] = useState<"updated" | "title">("updated");
  const [query, setQuery] = useState("");
  const [statWindow, setStatWindow] = useState<"all" | "published" | "draft" | "archived" | null>(null);
  const [detailCourse, setDetailCourse] = useState<InstructorDashboardCourse | null>(null);
  const [languagePending, startLanguageTransition] = useTransition();
  const en = locale === "en";
  const name = displayName.trim() || email.split("@")[0] || (en ? "Instructor" : "المدرّس");
  const unavailable = en ? "Not available with current instructor permissions" : "غير متاح وفق صلاحيات المدرّس الحالية";

  // Keep the app-wide locale in step with the server-provided value. This
  // effect only calls the context setter (not a local useState setter), so
  // it does not trigger a cascading render of this component.
  useEffect(() => {
    setLocale(initialLocale);
  }, [initialLocale, setLocale]);

  const filteredCourses = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase(en ? "en" : "ar");
    const rows = courses.filter((course) => {
      const matchesFilter = filter === "all" || course.status === filter;
      const title = (en ? course.title_en : course.title_ar).toLocaleLowerCase(en ? "en" : "ar");
      const category = (en ? course.category_en : course.category_ar).toLocaleLowerCase(en ? "en" : "ar");
      return matchesFilter && (!needle || title.includes(needle) || category.includes(needle));
    });
    rows.sort((a, b) => sort === "updated"
      ? b.updated_at.localeCompare(a.updated_at)
      : (en ? a.title_en : a.title_ar).localeCompare(en ? b.title_en : b.title_ar, en ? "en" : "ar"));
    return rows;
  }, [courses, en, filter, query, sort]);

  const counts = useMemo(() => ({
    total: courses.length,
    published: courses.filter((course) => course.status === "published").length,
    draft: courses.filter((course) => course.status === "draft").length,
    archived: courses.filter((course) => course.status === "archived").length
  }), [courses]);

  function toggleLanguage() {
    const next: Locale = en ? "ar" : "en";
    setLocalLocale(next);
    setLocale(next);
    startLanguageTransition(async () => {
      const saved = await updateInstructorLanguageAction(next);
      if (!saved) {
        const rollback: Locale = next === "ar" ? "en" : "ar";
        setLocalLocale(rollback);
        setLocale(rollback);
      } else {
        router.refresh();
      }
    });
  }

  const labels = {
    dashboard: en ? "Dashboard" : "لوحة المدرّس",
    courses: en ? "My Courses" : "دوراتي",
    all: en ? "All courses" : "كل الدورات",
    published: en ? "Published" : "منشورة",
    draft: en ? "Drafts" : "مسودات",
    archived: en ? "Archived" : "مؤرشفة",
    total: en ? "Assigned courses" : "الدورات المسندة",
    students: en ? "Students" : "الطلاب",
    profile: en ? "My Profile" : "ملفي الشخصي",
    create: en ? "Create Course" : "إنشاء دورة",
    search: en ? "Search your assigned courses…" : "ابحث في دوراتك المسندة…",
    noCourses: en ? "No courses assigned yet" : "لا توجد دورات مسندة بعد",
    noCoursesBody: en ? "Courses assigned to your instructor account will appear here. No sample records are shown." : "ستظهر هنا الدورات التي تُسند فعليًا إلى حساب المدرّس. لا تُعرض سجلات تجريبية.",
    noMatches: en ? "No courses match this view" : "لا توجد دورات تطابق هذا العرض",
    tryAgain: en ? "Try again" : "إعادة المحاولة"
  };

  const navigation: { label: string; icon: IconName; href: string; badge?: number }[] = [
    { label: labels.dashboard, icon: "dashboard", href: "#instructor-overview" },
    { label: labels.courses, icon: "book", href: "#instructor-courses" },
    { label: en ? "Analytics" : "التحليلات", icon: "chart", href: "#instructor-analytics" },
    { label: en ? "Messages" : "الرسائل", icon: "message", href: "/dashboard/messages", badge: unreadMessages },
    { label: labels.profile, icon: "profile", href: "#instructor-profile" },
    { label: en ? "Settings" : "الإعدادات", icon: "settings", href: "/account/settings" }
  ];

  return (
    <div className="student-dashboard instructor-dashboard" dir={en ? "ltr" : "rtl"}>
      <aside className="student-sidebar">
        <Link href="/dashboard" className="student-brand" aria-label="Nurse Academy">
          <span className="student-brand-mark" aria-hidden="true">N</span>
          <span><strong>Nurse Academy</strong><small>TEACH · GUIDE · GROW</small></span>
        </Link>
        <p className="student-nav-label">{en ? "INSTRUCTOR WORKSPACE" : "مساحة المدرّس"}</p>
        <nav className="student-nav" aria-label={en ? "Instructor navigation" : "تنقل المدرّس"}>
          {navigation.map((item, index) => <Link key={item.label} href={item.href} aria-current={index === 0 ? "page" : undefined}><Icon name={item.icon} />{item.label}{item.badge != null && !countsError && item.badge > 0 && <span className="student-nav-badge" aria-label={en ? `${item.badge} unread messages` : `${item.badge} رسائل غير مقروءة`}>{item.badge > 99 ? "99+" : item.badge}</span>}</Link>)}
        </nav>
        <div className="student-sidebar-support-links">
          <Link href="/dashboard/support" className="student-support-card"><span className="student-support-art" aria-hidden="true"><em><Icon name="question" size={18} /></em></span><span><strong>{en ? "Support" : "الدعم"}</strong><small>{en ? "Account and platform help" : "مساعدة الحساب والمنصة"}</small></span><Icon name="arrow" size={16} /></Link>
          <Link href="/nurse-ai" className="student-support-card student-ai-support-card"><span className="student-support-art" aria-hidden="true"><em><Icon name="question" size={18} /></em></span><span><strong>{en ? "AI Support" : "الدعم الذكي"}</strong><small>{en ? "Nurse AI guide" : "مساعد Nurse AI"}</small></span><Icon name="arrow" size={16} /></Link>
        </div>
        <div className="student-sidebar-footer">
          <AccountAvatar userId={userId} name={name} className="student-avatar student-avatar-small" />
          <span className="student-mini-profile"><strong>{name}</strong><small>{en ? "Instructor" : "مدرّس"}</small></span>
          <form action={signOutAction}><button type="submit" className="student-icon-button" aria-label={en ? "Sign out" : "تسجيل الخروج"} title={en ? "Sign out" : "تسجيل الخروج"}><Icon name="logout" size={17} /></button></form>
        </div>
      </aside>

      <main className="student-main instructor-main">
        <header className="student-topbar">
          <div className="student-greeting"><span>{en ? "INSTRUCTOR WORKSPACE" : "مساحة المدرّس"}</span><strong>{en ? `Hello, ${name}` : `مرحبًا، ${name}`}</strong></div>
          <label className="student-search instructor-search"><Icon name="search" size={18} /><span className="sr-only">{labels.search}</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={labels.search} /></label>
          <DashboardActions userId={userId} name={name} locale={locale} languagePending={languagePending} unreadNotifications={countsError ? 0 : unreadNotifications} onToggleLanguageAction={toggleLanguage} />
        </header>

        <h1 className="student-page-title">{labels.dashboard}</h1>
        <section className="student-hero instructor-hero" id="instructor-overview">
          <div className="student-hero-copy"><span className="student-eyebrow">{en ? "TEACH · GUIDE · GROW" : "علّم · وجّه · طوّر"}</span><h2>{en ? `Welcome back, ${name}` : `أهلًا بعودتك، ${name}`}</h2><p>{en ? "Your assigned courses and teaching workspace, in one place." : "دوراتك المسندة ومساحة عملك التعليمية في مكان واحد."}</p><div className="instructor-hero-actions"><a href="#instructor-courses" className="student-primary-button">{labels.courses}<Icon name="arrow" size={16} /></a><a href="#instructor-analytics" className="b26-hero-secondary">{en ? "Grading queue" : "قائمة انتظار التصحيح"}{analytics.loadError.assignments || analytics.loadError.submissions ? "" : ` (${analytics.totals.ungraded})`}<Icon name="assignment" size={16} /></a></div></div>
          <div className="student-hero-art" aria-hidden="true"><div className="student-art-orbit" /><div className="student-art-book"><span /><span /><span /></div><div className="student-art-pencil" /><div className="student-art-plus">+</div><div className="student-art-spark">✦</div></div>
        </section>

        <section className="instructor-stat-grid" aria-label={en ? "Course statistics" : "إحصاءات الدورات"}>
          <button type="button" className="student-stat-card student-stat-lavender" onClick={() => setStatWindow("all")} aria-label={en ? `${labels.total}: ${loadError ? "unavailable" : counts.total} — view details` : `${labels.total}: ${loadError ? "غير متاح" : counts.total} — عرض التفاصيل`} disabled={loadError}><span className="student-stat-icon"><Icon name="book" size={17} /></span><strong>{loadError ? "—" : counts.total}</strong><small>{labels.total}</small><span className="student-stat-hint">{en ? "View details" : "عرض التفاصيل"}</span></button>
          <button type="button" className="student-stat-card student-stat-mint" onClick={() => setStatWindow("published")} aria-label={en ? `Published courses: ${loadError ? "unavailable" : counts.published} — view details` : `دورات منشورة: ${loadError ? "غير متاح" : counts.published} — عرض التفاصيل`} disabled={loadError}><span className="student-stat-icon"><Icon name="check" size={17} /></span><strong>{loadError ? "—" : counts.published}</strong><small>{en ? "Published courses" : "دورات منشورة"}</small><span className="student-stat-hint">{en ? "View details" : "عرض التفاصيل"}</span></button>
          <button type="button" className="student-stat-card student-stat-yellow" onClick={() => setStatWindow("draft")} aria-label={en ? `Draft courses: ${loadError ? "unavailable" : counts.draft} — view details` : `دورات مسودة: ${loadError ? "غير متاح" : counts.draft} — عرض التفاصيل`} disabled={loadError}><span className="student-stat-icon"><Icon name="assignment" size={17} /></span><strong>{loadError ? "—" : counts.draft}</strong><small>{en ? "Draft courses" : "دورات مسودة"}</small><span className="student-stat-hint">{en ? "View details" : "عرض التفاصيل"}</span></button>
          <article className="student-stat-card student-stat-pink"><span className="student-stat-icon"><Icon name="students" size={17} /></span><strong>{analytics.loadError.enrollments ? "—" : analytics.totals.enrolled}</strong><small>{labels.students}</small>{analytics.loadError.enrollments ? <span className="student-stat-footnote">{en ? "Could not be loaded" : "تعذر التحميل"}</span> : <span className="student-stat-footnote">{en ? "Enrollments across your courses (a student in two courses counts twice)" : "مجموع التسجيلات في دوراتك (الطالب في دورتين يُحسب مرتين)"}</span>}</article>
        </section>

        <section className="student-course-section instructor-course-section" id="instructor-courses" aria-labelledby="instructor-courses-title">
          <div className="student-section-header"><div><span className="student-overline">{en ? "YOUR TEACHING PORTFOLIO" : "محتواك التعليمي"}</span><h2 id="instructor-courses-title">{labels.courses}<span className="student-course-count">{loadError ? "—" : counts.total}</span></h2></div><button type="button" className="student-outline-button instructor-disabled-action" disabled title={unavailable}><Icon name="lock" size={14} />{labels.create}</button></div>
          <div className="student-course-controls">
            <div className="student-tabs" role="tablist" aria-label={labels.courses}>
              {([{ id: "all", label: labels.all }, { id: "published", label: labels.published }, { id: "draft", label: labels.draft }, { id: "archived", label: labels.archived }] as const).map((item) => <button key={item.id} type="button" role="tab" aria-selected={filter === item.id} className={filter === item.id ? "is-active" : ""} onClick={() => setFilter(item.id)}>{item.label}{item.id !== "all" && <small>{loadError ? "—" : counts[item.id]}</small>}</button>)}
            </div>
            <label className="student-sort"><span>{en ? "Sort" : "الترتيب"}<span className="sr-only">{en ? " courses by" : " الدورات حسب"}</span></span><select value={sort} onChange={(event) => setSort(event.target.value as "updated" | "title")} aria-label={en ? "Sort courses" : "ترتيب الدورات"}><option value="updated">{en ? "Recently updated" : "الأحدث تحديثًا"}</option><option value="title">{en ? "Title" : "العنوان"}</option></select></label>
          </div>

          {loadError ? <div className="student-empty student-empty-error" role="alert"><Icon name="lock" size={24} /><h3>{en ? "Course data could not be loaded" : "تعذر تحميل بيانات الدورات"}</h3><p>{en ? "Try again later. The dashboard does not substitute demo records for your account data." : "حاول مرة أخرى لاحقًا. لا تستبدل اللوحة بيانات حسابك بسجلات تجريبية."}</p><button type="button" className="student-outline-button" onClick={() => router.refresh()}>{labels.tryAgain}</button></div>
            : courses.length === 0 ? <div className="student-empty"><span className="student-empty-icon"><Icon name="book" size={24} /></span><h3>{labels.noCourses}</h3><p>{labels.noCoursesBody}</p></div>
              : filteredCourses.length === 0 ? <div className="student-empty student-empty-compact"><span className="student-empty-icon"><Icon name="search" size={22} /></span><h3>{labels.noMatches}</h3><p>{en ? "Adjust the search or choose a different status." : "عدّل البحث أو اختر حالة أخرى."}</p></div>
                : <div className="student-course-grid instructor-course-grid">{filteredCourses.map((course, index) => {
                  const title = en ? course.title_en : course.title_ar;
                  const category = (en ? course.category_en : course.category_ar).trim();
                  const level = (en ? course.level_en : course.level_ar).trim();
                  const statusClass = `instructor-status-${course.status}`;
                  const pastel = ["lavender", "mint", "yellow", "pink", "sky"][index % 5];
                  return <article className="student-course-card instructor-course-card" key={course.id}>
                    <div className={`student-course-art student-pastel-${pastel} instructor-course-art`}><span className="student-course-art-symbol"><Icon name="book" size={28} /></span><span className={`instructor-status ${statusClass}`}>{statusLabel(course.status, en)}</span><span className="student-course-decoration" aria-hidden="true" /></div>
                    <div className="student-course-card-body"><div className="student-course-title-row"><h3><button type="button" className="instructor-course-title-button" onClick={() => setDetailCourse(course)} aria-label={en ? `${title} — view details` : `${title} — عرض التفاصيل`}><CourseTitle titleEn={course.title_en} titleAr={course.title_ar} /></button></h3><span className="student-enrolled-date"><Icon name="calendar" size={12} />{formatUpdatedAt(course.updated_at, locale)}</span></div>
                      {category ? <p className="student-course-description">{category}{level ? ` · ${level}` : ""}</p> : <p className="student-course-description student-course-description-muted">{en ? "No category details are available." : "لا تتوفر تفاصيل الفئة."}</p>}
                      <div className="instructor-course-card-footer"><span>{en ? "Assigned to your instructor account" : "مسندة إلى حساب المدرّس الحالي"}</span>{course.status === "published" ? <Link href={`/courses/${course.slug}`} className="student-course-cta">{en ? "View course" : "عرض الدورة"}<Icon name="arrow" size={14} /></Link> : <span className="instructor-readonly-tag" title={unavailable}><Icon name="lock" size={13} />{en ? "View only" : "عرض فقط"}</span>}</div>
                    </div>
                  </article>;
                })}</div>}
          <p className="student-data-note">{en ? "Only courses assigned to this authenticated instructor account are listed. Content editing is unavailable under current database policies." : "تُعرض الدورات المسندة لهذا الحساب الموثق فقط. تعديل المحتوى غير متاح وفق سياسات قاعدة البيانات الحالية."}</p>
        </section>

        <TeacherAnalytics analytics={analytics} courses={courses} locale={locale} />

        <section className="instructor-insights" aria-labelledby="instructor-insights-title">
          <div className="student-section-header"><div><span className="student-overline">{en ? "TEACHING ACTIVITY" : "النشاط التعليمي"}</span><h2 id="instructor-insights-title">{en ? "Activities & messages" : "الأنشطة والرسائل"}</h2></div></div>
          <div className="instructor-unavailable-grid">
            <article className="instructor-unavailable-card"><span className="instructor-unavailable-icon"><Icon name="calendar" /></span><div><h3>{en ? "Due this week" : "مستحق هذا الأسبوع"}</h3>
              {upcomingError ? <p>{en ? "Due assignments could not be loaded right now." : "تعذر تحميل الواجبات المستحقة حاليًا."}</p>
                : upcoming.length === 0 ? <p>{en ? "No published assignments are due in the next 7 days." : "لا توجد واجبات منشورة مستحقة خلال الأيام السبعة القادمة."}</p>
                  : <ul className="instructor-due-list">{upcoming.map((item) => <li key={item.id}><strong>{en ? item.titleEn : item.titleAr}</strong><span>{en ? item.courseTitleEn : item.courseTitleAr} · {new Intl.DateTimeFormat(locale === "ar" ? "ar" : "en", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(item.dueAt))}</span></li>)}</ul>}
            </div></article>
            <article className="instructor-unavailable-card"><span className="instructor-unavailable-icon"><Icon name="message" /></span><div><h3>{en ? "Messages" : "الرسائل"}</h3><p>{en ? "Exam results and the grading queue are in the analytics section above. Assignment creation, submission and grading are available from each course builder." : "نتائج الامتحانات وقائمة انتظار التصحيح في قسم التحليلات أعلاه. إنشاء الواجبات وتسليمها وتصحيحها متاحة من منشئ كل دورة."}</p><Link href="/dashboard/messages" className="student-course-cta">{en ? "Open inbox" : "فتح البريد"}{!countsError && unreadMessages > 0 && <span className="student-nav-badge">{unreadMessages > 99 ? "99+" : unreadMessages}</span>}</Link></div></article>
          </div>
        </section>
        <p className="student-data-note">{en ? "Student records and other instructors’ assignments remain protected by database access policies." : "تظل سجلات الطلاب وإسنادات المدرسين الآخرين محمية بسياسات الوصول في قاعدة البيانات."}</p>
      </main>

      <aside className="student-profile-column instructor-profile-column" id="instructor-profile">
        <section className="student-profile-card" aria-label={en ? "Instructor profile and summary" : "ملف المدرّس والملخص"}>
          <div className="student-profile-cover"><span className="student-cover-cross cross-one">+</span><span className="student-cover-cross cross-two">✦</span><span className="student-cover-wave" /></div>
          <div className="student-profile-card-body"><div className="student-profile-summary"><AccountAvatar userId={userId} name={name} className="student-avatar student-avatar-large" /><Link href="/account/settings" className="student-edit-button">{en ? "Account settings" : "إعدادات الحساب"}</Link></div>
            <h2>{name}</h2><p className="student-profile-email" dir="ltr">{email}</p><span className="student-role-pill"><Icon name="profile" size={13} />{en ? "Instructor" : "مدرّس"}</span>
            <div className="student-profile-divider" />
            <div className="student-stats-grid">
              <button type="button" className="student-stat-card student-stat-lavender" onClick={() => setStatWindow("all")} aria-label={en ? `Assigned: ${loadError ? "unavailable" : counts.total} — view details` : `مسندة: ${loadError ? "غير متاح" : counts.total} — عرض التفاصيل`} disabled={loadError}><span className="student-stat-icon"><Icon name="book" size={16} /></span><strong>{loadError ? "—" : counts.total}</strong><small>{en ? "Assigned" : "مسندة"}</small><span className="student-stat-hint">{en ? "View details" : "عرض التفاصيل"}</span></button>
              <button type="button" className="student-stat-card student-stat-mint" onClick={() => setStatWindow("published")} aria-label={en ? `Published: ${loadError ? "unavailable" : counts.published} — view details` : `منشورة: ${loadError ? "غير متاح" : counts.published} — عرض التفاصيل`} disabled={loadError}><span className="student-stat-icon"><Icon name="check" size={16} /></span><strong>{loadError ? "—" : counts.published}</strong><small>{en ? "Published" : "منشورة"}</small><span className="student-stat-hint">{en ? "View details" : "عرض التفاصيل"}</span></button>
              <button type="button" className="student-stat-card student-stat-yellow" onClick={() => setStatWindow("draft")} aria-label={en ? `Drafts: ${loadError ? "unavailable" : counts.draft} — view details` : `مسودات: ${loadError ? "غير متاح" : counts.draft} — عرض التفاصيل`} disabled={loadError}><span className="student-stat-icon"><Icon name="assignment" size={16} /></span><strong>{loadError ? "—" : counts.draft}</strong><small>{en ? "Drafts" : "مسودات"}</small><span className="student-stat-hint">{en ? "View details" : "عرض التفاصيل"}</span></button>
              <article className="student-stat-card student-stat-pink"><span className="student-stat-icon"><Icon name="students" size={16} /></span><strong>{analytics.loadError.enrollments ? "—" : analytics.totals.enrolled}</strong><small>{labels.students}</small>{analytics.loadError.enrollments ? <span className="student-stat-footnote">{en ? "Could not be loaded" : "تعذر التحميل"}</span> : <span className="student-stat-footnote">{en ? "Enrollments across your courses" : "مجموع التسجيلات في دوراتك"}</span>}</article>
            </div>
          </div>
        </section>
        <section className="student-badges-section" aria-labelledby="instructor-achievements-title"><div className="student-badges-heading"><div><span className="student-overline">{en ? "ACHIEVEMENTS" : "الإنجازات"}</span><h2 id="instructor-achievements-title">{en ? "My achievements" : "إنجازاتي"}</h2></div></div><div className="student-badges-empty"><span className="student-badges-empty-icon"><Icon name="check" size={18} /></span><p>{en ? "Achievement records are not available for this account yet; no sample badges are shown." : "لا توجد سجلات إنجازات فعلية لهذا الحساب حتى الآن؛ لا نعرض شارات تجريبية."}</p></div></section>
        <section className="student-offers-section" aria-labelledby="instructor-offers-title"><div className="student-badges-heading"><div><span className="student-overline">{en ? "CURRENTLY AVAILABLE" : "المتاح فعليًا"}</span><h2 id="instructor-offers-title">{en ? "Offers" : "العروض"}</h2></div></div><div className="student-offers-empty"><p>{en ? "No offers are published in this dashboard yet; sample promotions are not shown." : "لا توجد عروض منشورة في هذه اللوحة حاليًا؛ لا نعرض عروضًا تجريبية."}</p><Link href="/opportunities">{en ? "Browse published opportunities" : "استعرض الفرص المنشورة"}<Icon name="arrow" size={13} /></Link></div></section>
        <section className="student-privacy-note"><Icon name="lock" size={15} /><p>{en ? "Access is limited to this instructor’s assigned courses. Other instructors’ and student records are not shown." : "يقتصر الوصول على الدورات المسندة لهذا المدرّس. لا تُعرض سجلات المدرسين الآخرين أو الطلاب."}</p></section>
      </aside>
      {statWindow && (() => {
        const bucket = statWindow === "all" ? courses : courses.filter((course) => course.status === statWindow);
        const windowTitle = statWindow === "all" ? `${labels.total} (${counts.total})` : statWindow === "published" ? `${en ? "Published courses" : "دورات منشورة"} (${counts.published})` : statWindow === "draft" ? `${en ? "Draft courses" : "دورات مسودة"} (${counts.draft})` : `${en ? "Archived courses" : "دورات مؤرشفة"} (${counts.archived})`;
        return <FloatingWindow dir={en ? "ltr" : "rtl"} title={windowTitle} onClose={() => setStatWindow(null)} closeLabel={en ? "Close" : "إغلاق"}>
          {bucket.length === 0 ? (
            <FloatingWindowEmpty>{en ? "No courses in this group yet." : "لا توجد دورات في هذه الفئة بعد."}</FloatingWindowEmpty>
          ) : (
            <FloatingWindowList>{bucket.map((course) => <FloatingWindowRow key={course.id} title={<CourseTitle titleEn={course.title_en} titleAr={course.title_ar} />} meta={statusLabel(course.status, en)} href={`/dashboard/instructor/courses/${course.id}`} onNavigate={() => setStatWindow(null)} />)}</FloatingWindowList>
          )}
        </FloatingWindow>;
      })()}
      {detailCourse && (() => {
        const category = (en ? detailCourse.category_en : detailCourse.category_ar).trim();
        const level = (en ? detailCourse.level_en : detailCourse.level_ar).trim();
        return <FloatingWindow dir={en ? "ltr" : "rtl"} title={<CourseTitle titleEn={detailCourse.title_en} titleAr={detailCourse.title_ar} />} onClose={() => setDetailCourse(null)} closeLabel={en ? "Close" : "إغلاق"}>
          <div className="floating-window-facts">
            <span>{en ? "Status" : "الحالة"}: {statusLabel(detailCourse.status, en)}</span>
            {category && <span>{en ? "Category" : "التصنيف"}: {category}</span>}
            {level && <span>{en ? "Level" : "المستوى"}: {level}</span>}
            <span>{en ? "Updated" : "آخر تحديث"}: {formatUpdatedAt(detailCourse.updated_at, locale)}</span>
          </div>
          <p>{en ? "This course is assigned to your instructor account. Open the builder to author lessons and manage exams." : "هذه الدورة مسندة إلى حساب المدرّس الحالي. افتح المنشئ لإنشاء الدروس وإدارة الامتحانات."}</p>
          <FloatingWindowActions>
            <Link className="fw-primary" href={`/dashboard/instructor/courses/${detailCourse.id}`} onClick={() => setDetailCourse(null)}>{en ? "Open builder" : "فتح المنشئ"}</Link>
            {detailCourse.status === "published" && <Link className="fw-secondary" href={`/courses/${detailCourse.slug}`} onClick={() => setDetailCourse(null)}>{en ? "View course" : "عرض الدورة"}</Link>}
          </FloatingWindowActions>
        </FloatingWindow>;
      })()}
    </div>
  );
}
