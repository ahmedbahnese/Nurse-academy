"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition, type ReactNode } from "react";
import { AccountAvatar } from "@/components/account-avatar";
import { FloatingWindow, FloatingWindowActions, FloatingWindowEmpty, FloatingWindowList, FloatingWindowRow } from "@/components/floating-window";
import { CourseTitle } from "@/components/course-title";
import { signOutAction } from "@/app/auth/actions";
import type { StudentCertificateItem, StudentPlanItem, StudentWeeklyActivity } from "@/app/dashboard/page";
import type { OverallProgress } from "@/lib/learning-stats";
import { updateStudentLanguageAction } from "@/app/dashboard/actions";
import { DashboardActions } from "@/components/dashboard-controls";
import { useLanguage } from "@/components/language-provider";

type Locale = "ar" | "en";
type DashboardCourse = {
  id: string;
  title_ar: string;
  title_en: string;
  description_ar: string;
  description_en: string;
  slug: string;
  enrolledAt: string;
  status: "active" | "completed";
  lessonCount: number;
  resourceCount: number;
  progress: number;
  completedLessons: number;
  lessonSlug: string | null;
  lastActivity: string | null;
};
type Props = {
  userId: string;
  email: string;
  displayName: string;
  locale: Locale;
  courses: DashboardCourse[];
  certificates: StudentCertificateItem[];
  examsPassed: number;
  weekly: StudentWeeklyActivity;
  streak: number;
  overall: OverallProgress;
  plan: StudentPlanItem[];
  dueDates: string[];
  unreadMessages: number;
  unreadNotifications: number;
  loadError: boolean;
  certificatesError: boolean;
  examsError: boolean;
  planError: boolean;
  countsError: boolean;
};
type CourseTab = "all" | "progress" | "completed" | "favorites";
type SortOrder = "progress-desc" | "progress-asc" | "newest" | "title";
type IconName = "dashboard" | "book" | "chart" | "message" | "settings" | "life" | "search" | "bell" | "globe" | "person" | "logout" | "star" | "lesson" | "resource" | "certificate" | "check" | "arrow" | "close" | "heart" | "calendar";

function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  const paths: Record<IconName, ReactNode> = {
    dashboard: <><rect x="3" y="3" width="8" height="8" rx="2" /><rect x="13" y="3" width="8" height="5" rx="2" /><rect x="13" y="10" width="8" height="11" rx="2" /><rect x="3" y="13" width="8" height="8" rx="2" /></>,
    book: <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22z" /><path d="M4 5.5v14A2.5 2.5 0 0 1 6.5 17H20M8 7h8M8 11h7" /></>,
    chart: <><path d="M4 19V5M4 19h17" /><path d="m7 15 4-4 3 2 6-7" /><path d="M17 6h3v3" /></>,
    message: <><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H5l-2 2v-6A7.5 7.5 0 1 1 20 11.5Z" /><path d="M8 11h.01M12 11h.01M16 11h.01" /></>,
    settings: <><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.6a8 8 0 0 1-1.5.9l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.5-.9l-1.7.6-1.4-2.4 1.4-1.1a7 7 0 0 1 0-1.8l-1.4-1.1 1.4-2.4 1.7.6a8 8 0 0 1 1.5-.9l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.5.9l1.7-.6 1.4 2.4-1.4 1.1a7 7 0 0 1 0 1.8Z" /></>,
    life: <><circle cx="12" cy="12" r="9" /><path d="M9.2 9a2.9 2.9 0 0 1 5.6 1c0 2-2.8 2.2-2.8 4M12 17.5h.01" /></>,
    search: <><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.5 4.5" /></>,
    bell: <><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></>,
    globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></>,
    person: <><circle cx="12" cy="8" r="3.5" /><path d="M5 20c.6-3.4 3.2-5 7-5s6.4 1.6 7 5" /></>,
    logout: <><path d="M10 17l5-5-5-5M15 12H3" /><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" /></>,
    star: <><path d="m12 3 2.8 5.8 6.4.9-4.6 4.5 1.1 6.4-5.7-3-5.7 3 1.1-6.4-4.6-4.5 6.4-.9z" /></>,
    lesson: <><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 8h8M8 12h8M8 16h4" /></>,
    resource: <><path d="M5 4h14v16H5z" /><path d="M8 8h8M8 12h8M8 16h5" /></>,
    certificate: <><circle cx="12" cy="9" r="6" /><path d="m8 14-1 7 5-3 5 3-1-7" /><path d="m10 9 1.3 1.3L14 7.5" /></>,
    check: <><path d="m5 12 4 4L19 6" /></>,
    arrow: <><path d="M5 12h14M13 6l6 6-6 6" /></>,
    close: <><path d="m6 6 12 12M18 6 6 18" /></>,
    heart: <><path d="M20.8 8.8c0 5.1-8.8 10.2-8.8 10.2S3.2 13.9 3.2 8.8A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 8.8 1.6Z" /></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></>
  };
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" {...common}>{paths[name]}</svg>;
}

function displayDate(value: string, locale: Locale) {
  return new Intl.DateTimeFormat(locale === "ar" ? "ar" : "en", { month: "short", year: "numeric" }).format(new Date(value));
}

function formatDue(value: string, locale: Locale) {
  return new Intl.DateTimeFormat(locale === "ar" ? "ar" : "en", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(value));
}

/** Month calendar (Monday-first) marking real assignment due dates. */
function MiniCalendar({ dueDates, locale }: { dueDates: string[]; locale: Locale }) {
  const ar = locale === "ar";
  const now = new Date();
  const [offset, setOffset] = useState(0); // 0 = current month, 1 = next month (the loader's window covers both)
  const dueSet = useMemo(() => new Set(dueDates), [dueDates]);
  const todayKey = new Date().toISOString().slice(0, 10);
  const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1));
  const year = month.getUTCFullYear();
  const monthIndex = month.getUTCMonth();
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const leadBlanks = (month.getUTCDay() + 6) % 7; // Monday-first
  const monday = new Date(Date.UTC(2026, 10, 30)); // a known Monday, for weekday headers
  const headers = Array.from({ length: 7 }, (_, i) => {
    const day = new Date(monday.getTime() + i * 86_400_000);
    return new Intl.DateTimeFormat(locale === "ar" ? "ar" : "en", { weekday: "short" }).format(day);
  });
  const monthLabel = new Intl.DateTimeFormat(locale === "ar" ? "ar" : "en", { month: "long", year: "numeric" }).format(month);
  return (
    <div className="student-calendar">
      <div className="student-calendar-header">
        <button type="button" onClick={() => setOffset(0)} disabled={offset === 0} aria-label={ar ? "الشهر الحالي" : "Current month"}>‹</button>
        <strong>{monthLabel}</strong>
        <button type="button" onClick={() => setOffset(1)} disabled={offset === 1} aria-label={ar ? "الشهر التالي" : "Next month"}>›</button>
      </div>
      <div className="student-calendar-grid" role="grid" aria-label={monthLabel}>
        {headers.map((label) => <span key={label} className="student-calendar-weekday" role="columnheader">{label}</span>)}
        {Array.from({ length: leadBlanks }, (_, i) => <span key={`blank-${i}`} className="student-calendar-blank" />)}
        {Array.from({ length: daysInMonth }, (_, i) => {
          const day = i + 1;
          const key = `${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
          const hasDue = dueSet.has(key);
          const isToday = key === todayKey;
          return (
            <span key={key} role="gridcell" aria-label={hasDue ? `${key} — ${ar ? "واجب مستحق" : "assignment due"}` : key} className={`student-calendar-day${isToday ? " is-today" : ""}${hasDue ? " has-due" : ""}`}>
              {day}{hasDue && <i aria-hidden="true" />}
            </span>
          );
        })}
      </div>
      <p className="student-calendar-legend"><i aria-hidden="true" />{ar ? "نقطة = واجب مستحق في ذلك اليوم" : "Dot = an assignment is due that day"}</p>
    </div>
  );
}

export function StudentDashboard(props: Props) {
  const { userId, email, displayName, locale: initialLocale, courses, certificates, examsPassed, weekly, streak, overall, plan, dueDates, unreadMessages, unreadNotifications, loadError, certificatesError, examsError, planError, countsError } = props;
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
  const [tab, setTab] = useState<CourseTab>("all");
  const [sort, setSort] = useState<SortOrder>("progress-desc");
  const favoriteKey = `nurse-academy:favorites:v1:${userId}`;
  // Favorites are browser-local (not a server record). Read them once in a
  // lazy initializer — guarded for SSR — instead of loading them in an
  // effect, so the star state is correct on the first render.
  const [favorites, setFavorites] = useState<string[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const stored = window.localStorage.getItem(favoriteKey);
      const parsed = stored ? JSON.parse(stored) : [];
      return Array.isArray(parsed) ? parsed.filter((value): value is string => typeof value === "string") : [];
    } catch {
      return [];
    }
  });
  const [statWindow, setStatWindow] = useState<"all" | "completed" | "active" | null>(null);
  const [detailCourse, setDetailCourse] = useState<DashboardCourse | null>(null);
  const [certWindow, setCertWindow] = useState(false);
  const [languagePending, startLanguageTransition] = useTransition();
  const ar = locale === "ar";
  const safeName = displayName.trim() || email.split("@")[0] || (ar ? "الطالب" : "Student");

  // Keep the app-wide locale in step with the server-provided value. This
  // effect only calls the context setter (not a local useState setter), so
  // it does not trigger a cascading render of this component.
  useEffect(() => {
    setLocale(initialLocale);
  }, [initialLocale, setLocale]);

  useEffect(() => {
    try {
      window.localStorage.setItem(favoriteKey, JSON.stringify(favorites));
    } catch {
      // The UI remains usable when browser storage is disabled; it is not a server-side favorite record.
    }
  }, [favoriteKey, favorites]);

  const visibleCourses = useMemo(() => {
    let items = [...courses];
    if (tab === "progress") items = items.filter((course) => course.status === "active");
    if (tab === "completed") items = items.filter((course) => course.status === "completed");
    if (tab === "favorites") items = items.filter((course) => favorites.includes(course.id));
    items.sort((a, b) => {
      if (sort === "progress-desc") return b.progress - a.progress || b.enrolledAt.localeCompare(a.enrolledAt);
      if (sort === "progress-asc") return a.progress - b.progress || b.enrolledAt.localeCompare(a.enrolledAt);
      if (sort === "newest") return b.enrolledAt.localeCompare(a.enrolledAt);
      return (ar ? a.title_ar : a.title_en).localeCompare(ar ? b.title_ar : b.title_en, ar ? "ar" : "en");
    });
    return items;
  }, [ar, courses, favorites, sort, tab]);

  const continueCourses = useMemo(() => courses
    .filter((course) => course.status === "active")
    .sort((a, b) => (b.lastActivity ?? b.enrolledAt).localeCompare(a.lastActivity ?? a.enrolledAt))
    .slice(0, 3), [courses]);
  const maxActivity = Math.max(1, ...weekly.days.map((day) => day.count));
  const weekNote = weekly.thisWeek === 0 && weekly.lastWeek === 0
    ? (ar ? "لا دروس مكتملة في الأسبوعين الأخيرين" : "No lessons completed in the last two weeks")
    : weekly.lastWeek === 0
      ? (ar ? "أول أسبوع نشط لك" : "Your first active week")
      : weekly.thisWeek === weekly.lastWeek
        ? (ar ? "مثل الأسبوع الماضي" : "Same as last week")
        : weekly.thisWeek > weekly.lastWeek
          ? (ar ? `أعلى بنسبة ${Math.round(((weekly.thisWeek - weekly.lastWeek) / weekly.lastWeek) * 100)}% من الأسبوع الماضي` : `${Math.round(((weekly.thisWeek - weekly.lastWeek) / weekly.lastWeek) * 100)}% more than last week`)
          : (ar ? `أقل بنسبة ${Math.round(((weekly.lastWeek - weekly.thisWeek) / weekly.lastWeek) * 100)}% من الأسبوع الماضي` : `${Math.round(((weekly.lastWeek - weekly.thisWeek) / weekly.lastWeek) * 100)}% less than last week`);

  function toggleLanguage() {
    const next: Locale = ar ? "en" : "ar";
    setLocalLocale(next);
    setLocale(next);
    startLanguageTransition(async () => {
      const saved = await updateStudentLanguageAction(next);
      if (!saved) {
        const rollback: Locale = next === "ar" ? "en" : "ar";
        setLocalLocale(rollback);
        setLocale(rollback);
      } else {
        router.refresh();
      }
    });
  }

  function toggleFavorite(courseId: string) {
    setFavorites((current) => current.includes(courseId) ? current.filter((id) => id !== courseId) : [...current, courseId]);
  }

  const labels = {
    dashboard: ar ? "لوحة التحكم" : "Dashboard",
    courses: ar ? "الدورات" : "Courses",
    progress: ar ? "تقرير التقدم" : "Progress Report",
    messages: ar ? "الرسائل" : "Messages",
    settings: ar ? "الإعدادات" : "Settings",
    support: ar ? "الدعم والمساعدة" : "Support",
    explore: ar ? "استكشف الدورات" : "Explore Courses",
    myCourses: ar ? "دوراتي" : "My Courses",
    all: ar ? "الكل" : "All",
    inProgress: ar ? "قيد التقدم" : "In Progress",
    completed: ar ? "مكتملة" : "Completed",
    favourites: ar ? "المفضلة" : "Favourites",
    total: ar ? "إجمالي الدورات" : "Total Courses",
    completeLabel: ar ? "دورات مكتملة" : "Courses Completed",
    activeLabel: ar ? "قيد التقدم" : "Courses In Progress",
    certificate: ar ? "الشهادات" : "Certifications",
    badges: ar ? "شاراتي" : "My Badges",
    viewAll: ar ? "عرض الكل" : "View all",
    noCoursesTitle: ar ? "رحلتك التعليمية تبدأ هنا" : "Your learning journey starts here",
    noCoursesCopy: ar ? "ستظهر هنا الدورات التي تسجل فيها فعليًا. استكشف الكتالوج للاطلاع على الدورات المنشورة." : "Courses you are actually enrolled in will appear here. Browse the catalog for published courses.",
    noFilterTitle: ar ? "لا توجد دورات في هذا القسم" : "No courses in this view",
    searchPlaceholder: ar ? "ابحث عن دورة..." : "Search for courses...",
    lessonsCompleted: ar ? "دروس مكتملة" : "Lessons Completed",
    examsPassed: ar ? "امتحانات ناجحة" : "Exams Passed",
    dayStreak: ar ? "أيام متتالية" : "Day Streak",
    activity: ar ? "نشاط التعلم" : "Your Learning Activity",
    lessonsThisWeek: ar ? "درس مكتمل هذا الأسبوع" : "lessons completed this week",
    overallProgress: ar ? "تقدم التعلم" : "Learning Progress",
    continueLearning: ar ? "واصل التعلم" : "Continue Learning",
    todayPlan: ar ? "خطة اليوم" : "Today's Plan",
    achievements: ar ? "إنجازاتي" : "My Achievements",
    submitted: ar ? "تم التسليم" : "Submitted",
    due: ar ? "مستحق" : "Due",
    noPlanTitle: ar ? "لا واجبات مستحقة هذا الأسبوع" : "No assignments due this week",
    noPlanCopy: ar ? "ستظهر هنا الواجبات المستحقة من دوراتك المسجلة، مع مواعيدها." : "Assignments due from your enrolled courses will appear here, with their due dates.",
    noCertificatesTitle: ar ? "لم تصدر لك شهادات بعد" : "No certificates issued yet",
    noCertificatesCopy: ar ? "أكمل دورة واجتز اختبارها ليصدر لك شهادة موثقة برقم تحقق." : "Complete a course and pass its exam to earn a verified certificate.",
    unavailableNote: ar ? "تعذر التحميل حاليًا" : "Could not be loaded right now",
    inProgressLabel: ar ? "قيد التقدم" : "In Progress",
    upcomingLabel: ar ? "قادمة" : "Upcoming"
  };

  return (
    <div className="student-dashboard" dir={ar ? "rtl" : "ltr"}>
      <aside className="student-sidebar">
        <Link href="/dashboard" className="student-brand" aria-label="Nurse Academy">
          <span className="student-brand-mark" aria-hidden="true">N</span>
          <span><strong>Nurse Academy</strong><small>LEARN · CARE · EXCEL</small></span>
        </Link>
        <p className="student-nav-label">{ar ? "مساحة التعلم" : "LEARNING SPACE"}</p>
        <nav className="student-nav" aria-label={ar ? "التنقل" : "Navigation"}>
          <Link href="/dashboard" aria-current="page"><Icon name="dashboard" />{labels.dashboard}</Link>
          <Link href="/catalog"><Icon name="book" />{labels.courses}</Link>
          <Link href="/opportunities"><Icon name="star" />{ar ? "الفرص والمنح" : "Opportunities"}</Link>
          <Link href="/certificates/verify"><Icon name="certificate" />{ar ? "تحقق من شهادة" : "Verify certificate"}</Link>
          <a href="#student-progress"><Icon name="chart" />{labels.progress}</a>
          <Link href="/dashboard/messages"><Icon name="message" />{labels.messages}{!countsError && unreadMessages > 0 && <span className="student-nav-badge" aria-label={ar ? `${unreadMessages} رسائل غير مقروءة` : `${unreadMessages} unread messages`}>{unreadMessages > 99 ? "99+" : unreadMessages}</span>}</Link>
          <Link href="/account/settings"><Icon name="settings" />{labels.settings}</Link>
        </nav>
        <div className="student-sidebar-support-links">
          <Link href="/dashboard/support" className="student-support-card">
            <span className="student-support-art" aria-hidden="true"><i /><b /><em><Icon name="life" size={19} /></em></span>
            <span><strong>{labels.support}</strong><small>{ar ? "نحن هنا لمساعدتك" : "How can we help?"}</small></span>
            <Icon name="arrow" size={16} />
          </Link>
          <Link href="/nurse-ai" className="student-support-card student-ai-support-card">
            <span className="student-support-art" aria-hidden="true"><em><Icon name="star" size={18} /></em></span>
            <span><strong>{ar ? "الدعم الذكي" : "AI Support"}</strong><small>{ar ? "مساعد Nurse AI" : "Nurse AI guide"}</small></span>
            <Icon name="arrow" size={16} />
          </Link>
        </div>
        <div className="student-sidebar-footer">
          <AccountAvatar userId={userId} name={safeName} className="student-avatar student-avatar-small" />
          <span className="student-mini-profile"><strong>{safeName}</strong><small>{ar ? "طالب" : "Student"}</small></span>
          <form action={signOutAction}><button type="submit" className="student-icon-button" aria-label={ar ? "تسجيل الخروج" : "Sign out"} title={ar ? "تسجيل الخروج" : "Sign out"}><Icon name="logout" size={17} /></button></form>
        </div>
      </aside>

      <div className="student-main">
        <header className="student-topbar">
          <div className="student-greeting"><span>{ar ? "مساحة التعلم الخاصة بك" : "YOUR LEARNING SPACE"}</span><strong>{ar ? `مرحبًا، ${safeName}` : `Hello, ${safeName}`}</strong></div>
          <form className="student-search" action="/catalog" method="get">
            <label className="sr-only" htmlFor="student-course-search">{labels.searchPlaceholder}</label>
            <Icon name="search" size={18} /><input id="student-course-search" name="q" placeholder={labels.searchPlaceholder} />
          </form>
          <DashboardActions userId={userId} name={safeName} locale={locale} languagePending={languagePending} unreadNotifications={countsError ? 0 : unreadNotifications} onToggleLanguageAction={toggleLanguage} />
        </header>

        <h1 className="student-page-title">{labels.dashboard}</h1>
        <section className="student-hero" aria-label={ar ? "ابدأ رحلة التعلم" : "Start learning"}>
          <div className="student-hero-copy"><span className="student-eyebrow">{ar ? "تعلّم · اعتنِ · تميّز" : "LEARN · CARE · EXCEL"}</span><h2>{ar ? "تعلّم في أي وقت ومن أي مكان" : "Learn anytime and anywhere"}</h2><p>{ar ? "ابدأ رحلتك التعليمية وطور مهاراتك في التمريض." : "Start your learning journey and grow your nursing skills."}</p><Link href="/catalog" className="student-primary-button">{labels.explore}<Icon name="arrow" size={16} /></Link></div>
          <div className="student-hero-art" aria-hidden="true"><div className="student-art-orbit" /><div className="student-art-book"><span /><span /><span /></div><div className="student-art-pencil" /><div className="student-art-plus">+</div><div className="student-art-spark">✦</div></div>
        </section>

        <section className="student-quick-stats" aria-label={ar ? "إحصاءات سريعة" : "Quick stats"}>
          <article className="student-quick-stat student-stat-lavender"><span className="student-stat-icon"><Icon name="book" size={17} /></span><div><strong>{courses.length}</strong><small>{labels.total}</small></div></article>
          <article className="student-quick-stat student-stat-mint"><span className="student-stat-icon"><Icon name="lesson" size={17} /></span><div><strong>{overall.completed}</strong><small>{labels.lessonsCompleted}</small></div></article>
          <article className="student-quick-stat student-stat-yellow"><span className="student-stat-icon"><Icon name="check" size={17} /></span><div><strong>{examsError ? "—" : examsPassed}</strong><small>{labels.examsPassed}</small>{examsError && <span className="student-stat-footnote">{labels.unavailableNote}</span>}</div></article>
          <article className="student-quick-stat student-stat-pink"><span className="student-stat-icon"><Icon name="calendar" size={17} /></span><div><strong>{streak}</strong><small>{labels.dayStreak}</small></div></article>
        </section>

        <section className="student-insights-row">
          <article className="student-activity-card" aria-labelledby="student-activity-title">
            <div className="student-section-header"><div><span className="student-overline">{ar ? "آخر 7 أيام" : "LAST 7 DAYS"}</span><h2 id="student-activity-title">{labels.activity}</h2></div><span className="student-activity-delta">{weekNote}</span></div>
            <p className="student-activity-total"><strong>{weekly.thisWeek}</strong> {labels.lessonsThisWeek}</p>
            <div className="student-activity-chart" role="img" aria-label={`${labels.activity}: ${weekly.thisWeek} ${labels.lessonsThisWeek}`}>
              {weekly.days.map((day) => {
                const label = new Intl.DateTimeFormat(locale === "ar" ? "ar" : "en", { weekday: "short" }).format(day.date);
                return <div className="student-activity-bar-wrap" key={day.key}>
                  <span className="student-activity-bar-value" aria-hidden="true">{day.count > 0 ? day.count : ""}</span>
                  <span className="student-activity-bar" style={{ height: `${day.count === 0 ? 3 : Math.max(12, (day.count / maxActivity) * 100)}%` }} />
                  <span className="student-activity-bar-label">{label}</span>
                </div>;
              })}
            </div>
            <p className="student-data-note">{ar ? "يُحسب النشاط من الدروس المكتملة فعليًا في سجلك؛ لا نسجل ساعات التعلم." : "Activity counts lessons you actually completed; learning hours are not tracked."}</p>
          </article>

          <article className="student-progress-donut-card" aria-labelledby="student-overall-title">
            <div className="student-section-header"><div><span className="student-overline">{ar ? "كل دوراتك" : "ALL YOUR COURSES"}</span><h2 id="student-overall-title">{labels.overallProgress}</h2></div></div>
            <div className="student-donut-wrap">
              <svg viewBox="0 0 120 120" className="student-donut" role="img" aria-label={`${labels.overallProgress}: ${overall.percent}%`}>
                <circle cx="60" cy="60" r="52" className="student-donut-track" />
                <circle cx="60" cy="60" r="52" className="student-donut-value" strokeDasharray={`${(overall.percent / 100) * (2 * Math.PI * 52)} ${2 * Math.PI * 52}`} transform="rotate(-90 60 60)" />
                <text x="60" y="58" textAnchor="middle" className="student-donut-percent">{overall.percent}%</text>
                <text x="60" y="76" textAnchor="middle" className="student-donut-caption">{ar ? "مكتمل" : "Completed"}</text>
              </svg>
              <ul className="student-donut-legend">
                <li><span className="student-legend-dot legend-mint" /><strong>{overall.completed}</strong> {labels.completed}</li>
                <li><span className="student-legend-dot legend-lavender" /><strong>{overall.inProgress}</strong> {labels.inProgressLabel}</li>
                <li><span className="student-legend-dot legend-gray" /><strong>{overall.upcoming}</strong> {labels.upcomingLabel}</li>
              </ul>
            </div>
            <Link href="#student-courses-title" className="student-course-cta">{ar ? "عرض دوراتي" : "View my courses"}<Icon name="arrow" size={14} /></Link>
          </article>
        </section>

        {continueCourses.length > 0 && <section className="student-continue-section" aria-labelledby="student-continue-title">
          <div className="student-section-header"><div><span className="student-overline">{ar ? "واصل من حيث توقفت" : "PICK UP WHERE YOU LEFT OFF"}</span><h2 id="student-continue-title">{labels.continueLearning}</h2></div><Link href="#student-courses-title" className="student-mobile-explore">{labels.viewAll}<Icon name="arrow" size={14} /></Link></div>
          <div className="student-continue-grid">{continueCourses.map((course, index) => {
            const title = ar ? course.title_ar : course.title_en;
            const courseHref = course.lessonSlug ? `/courses/${course.slug}/lessons/${course.lessonSlug}` : `/courses/${course.slug}`;
            const pastel = ["mint", "lavender", "yellow", "pink", "sky"][index % 5];
            return <article className="student-continue-card" key={course.id}>
              <div className={`student-course-art student-pastel-${pastel} student-continue-art`}><span className="student-course-art-symbol" aria-hidden="true"><Icon name="book" size={24} /></span><span className="student-course-decoration" aria-hidden="true" /></div>
              <div className="student-continue-body"><h3><CourseTitle titleEn={course.title_en} titleAr={course.title_ar} /></h3><p>{course.completedLessons} / {course.lessonCount} {ar ? "دروس مكتملة" : "lessons complete"}</p>
                <div className="student-progress-track" role="progressbar" aria-label={`${title} ${ar ? "التقدم" : "progress"}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={course.progress}><span style={{ width: `${course.progress}%` }} /></div>
                <div className="student-continue-footer"><strong>{course.progress >= 100 ? <span className="b26-done-chip"><span aria-hidden="true">✓</span> {course.progress}%</span> : `${course.progress}%`}</strong><Link href={courseHref} className="student-course-cta">{ar ? "متابعة التعلم" : "Continue"}<Icon name="arrow" size={14} /></Link></div>
              </div>
            </article>;
          })}</div>
        </section>}

        <section className="student-course-section" aria-labelledby="student-courses-title">
          <div className="student-section-header"><div><span className="student-overline">{ar ? "مسارك التعليمي" : "YOUR LEARNING PATH"}</span><h2 id="student-courses-title">{labels.myCourses}<span className="student-course-count">{courses.length}</span></h2></div><Link href="/catalog" className="student-mobile-explore">{labels.explore}<Icon name="arrow" size={14} /></Link></div>
          <div className="student-course-controls">
            <div className="student-tabs" role="tablist" aria-label={labels.myCourses}>
              {([{ id: "all", label: labels.all }, { id: "progress", label: labels.inProgress }, { id: "completed", label: labels.completed }, { id: "favorites", label: labels.favourites }] as const).map((item) => <button key={item.id} type="button" role="tab" aria-selected={tab === item.id} className={tab === item.id ? "is-active" : ""} onClick={() => setTab(item.id)}>{item.label}{item.id === "favorites" && favorites.length > 0 && <small>{favorites.length}</small>}</button>)}
            </div>
            <label className="student-sort"><span>{ar ? "ترتيب حسب" : "Sort by"}</span><select value={sort} onChange={(event) => setSort(event.target.value as SortOrder)} aria-label={ar ? "ترتيب الدورات" : "Sort courses"}><option value="progress-desc">{ar ? "التقدم: الأعلى أولًا" : "Progress: highest first"}</option><option value="progress-asc">{ar ? "التقدم: الأقل أولًا" : "Progress: lowest first"}</option><option value="newest">{ar ? "الأحدث تسجيلًا" : "Most recently enrolled"}</option><option value="title">{ar ? "العنوان" : "Title"}</option></select></label>
          </div>

          {loadError ? <div className="student-empty student-empty-error" role="alert"><Icon name="life" size={25} /><h3>{ar ? "تعذر تحميل بيانات التعلم" : "Learning data could not be loaded"}</h3><p>{ar ? "حاول تحديث الصفحة لاحقًا. لم يتم استبدال بيانات حسابك بمحتوى تجريبي." : "Please refresh later. No sample content has been substituted for your account data."}</p><button type="button" className="student-outline-button" onClick={() => router.refresh()}>{ar ? "إعادة المحاولة" : "Try again"}</button></div> : courses.length === 0 ? <div className="student-empty"><span className="student-empty-icon"><Icon name="book" size={24} /></span><h3>{labels.noCoursesTitle}</h3><p>{labels.noCoursesCopy}</p><Link href="/catalog" className="student-primary-button">{labels.explore}<Icon name="arrow" size={16} /></Link></div> : visibleCourses.length === 0 ? <div className="student-empty student-empty-compact"><span className="student-empty-icon"><Icon name={tab === "favorites" ? "heart" : "book"} size={22} /></span><h3>{labels.noFilterTitle}</h3><p>{tab === "favorites" ? (ar ? "أضف دورة إلى المفضلة بزر النجمة في بطاقتها؛ سيُحفظ الاختيار على هذا المتصفح لهذا الحساب." : "Use the star on a course card to save a favourite in this browser for this account.") : (ar ? "ستظهر الدورات عند وجود تسجيلات فعلية." : "Courses appear when real enrollments are available.")}</p></div> : <div className="student-course-grid">{visibleCourses.map((course, index) => {
            const title = ar ? course.title_ar : course.title_en;
            const description = (ar ? course.description_ar : course.description_en).trim();
            const courseHref = course.lessonSlug ? `/courses/${course.slug}/lessons/${course.lessonSlug}` : `/courses/${course.slug}`;
            const favorite = favorites.includes(course.id);
            const pastel = ["mint", "lavender", "yellow", "pink", "sky"][index % 5];
            const buttonText = course.status === "completed" ? (ar ? "مراجعة الدورة" : "Review Course") : course.progress > 0 ? (ar ? "متابعة التعلم" : "Continue") : (ar ? "ابدأ الدورة" : "Start Course");
            return <article className="student-course-card" key={course.id}>
              <div className={`student-course-art student-pastel-${pastel}`}><span className="student-course-art-symbol" aria-hidden="true"><Icon name={index % 2 ? "book" : "lesson"} size={31} /></span><span className={`student-course-category${course.status === "completed" ? " b26-category-done" : ""}`}>{course.status === "completed" ? <>✓ {labels.completed}</> : labels.inProgress}</span><button type="button" aria-pressed={favorite} aria-label={favorite ? (ar ? `إزالة ${title} من المفضلة` : `Remove ${title} from favourites`) : (ar ? `إضافة ${title} إلى المفضلة` : `Add ${title} to favourites`)} className={`student-favorite ${favorite ? "is-favorite" : ""}`} onClick={() => toggleFavorite(course.id)}><Icon name="star" size={18} /></button><span className="student-course-decoration" aria-hidden="true" /></div>
              <div className="student-course-card-body"><div className="student-course-title-row"><h3><button type="button" className="student-course-title-button" onClick={() => setDetailCourse(course)} aria-label={ar ? `${title} — عرض التفاصيل` : `${title} — view details`}><CourseTitle titleEn={course.title_en} titleAr={course.title_ar} /></button></h3><span className="student-enrolled-date"><Icon name="calendar" size={12} />{displayDate(course.enrolledAt, locale)}</span></div>
                {description ? <p className="student-course-description">{description}</p> : <p className="student-course-description student-course-description-muted">{ar ? "لم يضف ناشر الدورة وصفًا بعد." : "The course publisher has not added a description."}</p>}
                <div className="student-course-facts"><span><Icon name="lesson" size={14} />{course.lessonCount} {ar ? "درس" : "lessons"}</span><span><Icon name="resource" size={14} />{course.resourceCount} {ar ? "مورد" : "resources"}</span>{(() => { const cert = certificates.find((item) => item.courseSlug === course.slug); return cert ? <Link href={`/certificates/${cert.id}`} className="b26-cert-fact"><span aria-hidden="true">✓</span> {ar ? "شهادة صادرة" : "Certificate issued"}</Link> : <span><Icon name="certificate" size={14} />{certificatesError ? (ar ? "الشهادة: غير متاح" : "Certificate: unavailable") : (ar ? "لا شهادة بعد" : "No certificate yet")}</span>; })()}</div>
                <div className="student-progress-row"><div className="student-progress-meta"><span>{ar ? "التقدم" : "Progress"}</span><strong>{course.progress}%</strong></div><div className="student-progress-track" role="progressbar" aria-label={`${title} ${ar ? "التقدم" : "progress"}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={course.progress}><span style={{ width: `${course.progress}%` }} /></div></div>
                <div className="student-course-card-footer"><span className="student-course-lesson-count">{course.completedLessons} / {course.lessonCount} {ar ? "دروس مكتملة" : "lessons complete"}</span><Link href={courseHref} className="student-course-cta">{buttonText}<Icon name="arrow" size={14} /></Link></div>
              </div>
            </article>;
          })}</div>}
        </section>
        <p className="student-data-note">{ar ? "تعرض اللوحة تسجيلات هذا الحساب وبيانات المحتوى المتاحة فقط." : "This dashboard shows only this account’s enrollments and available course data."}</p>
      </div>

      <aside className="student-profile-column">
        <section className="student-profile-card" id="student-profile" aria-label={ar ? "الملف الشخصي والإحصاءات" : "Profile and statistics"}>
          <div className="student-profile-cover"><span className="student-cover-cross cross-one">+</span><span className="student-cover-cross cross-two">✦</span><span className="student-cover-wave" /></div>
          <div className="student-profile-card-body"><div className="student-profile-summary"><AccountAvatar userId={userId} name={safeName} className="student-avatar student-avatar-large" /><Link href="/account/settings" className="student-edit-button">{ar ? "إعدادات الحساب" : "Account settings"}</Link></div>
            <h2>{safeName}</h2><p className="student-profile-email" dir="ltr">{email}</p><span className="student-role-pill"><Icon name="person" size={13} />{ar ? "طالب" : "Student"}</span>
            <div className="student-profile-divider" />
            <div className="student-stats-grid" id="student-progress">
              <button type="button" className="student-stat-card student-stat-lavender" onClick={() => setStatWindow("all")} aria-label={ar ? `${labels.total}: ${courses.length} — عرض التفاصيل` : `${labels.total}: ${courses.length} — view details`}><span className="student-stat-icon"><Icon name="book" size={17} /></span><strong>{courses.length}</strong><small>{labels.total}</small><span className="student-stat-hint">{ar ? "عرض التفاصيل" : "View details"}</span></button>
              <button type="button" className="student-stat-card student-stat-mint" onClick={() => setStatWindow("completed")} aria-label={ar ? `${labels.completeLabel}: ${courses.filter((course) => course.status === "completed").length} — عرض التفاصيل` : `${labels.completeLabel}: ${courses.filter((course) => course.status === "completed").length} — view details`}><span className="student-stat-icon"><Icon name="check" size={17} /></span><strong>{courses.filter((course) => course.status === "completed").length}</strong><small>{labels.completeLabel}</small><span className="student-stat-hint">{ar ? "عرض التفاصيل" : "View details"}</span></button>
              <button type="button" className="student-stat-card student-stat-yellow" onClick={() => setStatWindow("active")} aria-label={ar ? `${labels.activeLabel}: ${courses.filter((course) => course.status === "active").length} — عرض التفاصيل` : `${labels.activeLabel}: ${courses.filter((course) => course.status === "active").length} — view details`}><span className="student-stat-icon"><Icon name="chart" size={17} /></span><strong>{courses.filter((course) => course.status === "active").length}</strong><small>{labels.activeLabel}</small><span className="student-stat-hint">{ar ? "عرض التفاصيل" : "View details"}</span></button>
              <button type="button" className="student-stat-card student-stat-pink" onClick={() => setCertWindow(true)} aria-label={ar ? `${labels.certificate}: ${certificatesError ? "غير متاح" : certificates.length} — عرض التفاصيل` : `${labels.certificate}: ${certificatesError ? "unavailable" : certificates.length} — view details`}><span className="student-stat-icon"><Icon name="certificate" size={17} /></span><strong>{certificatesError ? "—" : certificates.length}</strong><small>{labels.certificate}</small>{certificatesError ? <span className="student-stat-footnote">{labels.unavailableNote}</span> : <span className="student-stat-hint">{ar ? "عرض التفاصيل" : "View details"}</span>}</button>
            </div>
          </div>
        </section>

        <section className="student-badges-section" aria-labelledby="student-badges-title"><div className="student-badges-heading"><div><span className="student-overline">{ar ? "إنجازاتك" : "ACHIEVEMENTS"}</span><h2 id="student-badges-title">{labels.achievements}</h2></div>{certificates.length > 4 && <button type="button" className="student-view-all-button" onClick={() => setCertWindow(true)}>{labels.viewAll}</button>}</div>
          {certificatesError ? <div className="student-badges-empty"><span className="student-badges-empty-icon"><Icon name="certificate" size={18} /></span><p>{labels.unavailableNote}</p></div>
            : certificates.length === 0 ? <div className="student-badges-empty"><span className="student-badges-empty-icon"><Icon name="certificate" size={18} /></span><p><strong>{labels.noCertificatesTitle}</strong><br />{labels.noCertificatesCopy}</p></div>
              : <ul className="student-achievements-list">{certificates.slice(0, 4).map((certificate) => <li key={certificate.id}><Link href={`/certificates/${certificate.id}`} className="student-achievement-row"><span className="student-achievement-icon"><Icon name="certificate" size={18} /></span><span><strong><CourseTitle titleEn={certificate.courseTitleEn} titleAr={certificate.courseTitleAr} /></strong><small dir="ltr">{certificate.certificateNumber} · {displayDate(certificate.issuedAt, locale)}</small></span><Icon name="arrow" size={15} /></Link></li>)}</ul>}
        </section>

        <section className="student-plan-section" aria-labelledby="student-plan-title"><div className="student-badges-heading"><div><span className="student-overline">{ar ? "الأسبوع القادم" : "NEXT 7 DAYS"}</span><h2 id="student-plan-title">{labels.todayPlan}</h2></div></div>
          {planError ? <div className="student-badges-empty"><p>{labels.unavailableNote}</p></div>
            : plan.length === 0 ? <div className="student-badges-empty"><span className="student-badges-empty-icon"><Icon name="calendar" size={18} /></span><p><strong>{labels.noPlanTitle}</strong><br />{labels.noPlanCopy}</p></div>
              : <ul className="student-plan-list">{plan.map((item) => <li key={item.id}><Link href={item.courseSlug ? `/courses/${item.courseSlug}` : "/catalog"} className="student-plan-row"><span className={`student-plan-state${item.submitted ? " is-submitted" : ""}`}><Icon name={item.submitted ? "check" : "calendar"} size={15} /></span><span><strong>{ar ? item.titleAr : item.titleEn}</strong><small><CourseTitle titleEn={item.courseTitleEn} titleAr={item.courseTitleAr} layout="inline" /> · {formatDue(item.dueAt, locale)}</small></span><em>{item.submitted ? labels.submitted : labels.due}</em></Link></li>)}</ul>}
          <MiniCalendar dueDates={dueDates} locale={locale} />
        </section>
        <section className="student-privacy-note"><Icon name="heart" size={15} /><p>{ar ? "بياناتك التعليمية خاصة بحسابك وتخضع لصلاحيات المنصة." : "Your learning records are private to your account and protected by platform access rules."}</p></section>
      </aside>
      {statWindow && (() => {
        const bucket = statWindow === "all" ? courses : courses.filter((course) => course.status === (statWindow === "completed" ? "completed" : "active"));
        const windowTitle = statWindow === "all" ? `${labels.total} (${courses.length})` : statWindow === "completed" ? `${labels.completeLabel} (${bucket.length})` : `${labels.activeLabel} (${bucket.length})`;
        return <FloatingWindow dir={ar ? "rtl" : "ltr"} title={windowTitle} onClose={() => setStatWindow(null)} closeLabel={ar ? "إغلاق" : "Close"}>
          {bucket.length === 0 ? (
            <FloatingWindowEmpty>{ar ? "لا توجد دورات في هذا القسم بعد." : "No courses in this group yet."}</FloatingWindowEmpty>
          ) : (
            <FloatingWindowList>{bucket.map((course) => <FloatingWindowRow key={course.id} title={<CourseTitle titleEn={course.title_en} titleAr={course.title_ar} />} meta={`${course.progress}% · ${course.completedLessons}/${course.lessonCount}`} href={`/courses/${course.slug}`} onNavigate={() => setStatWindow(null)} />)}</FloatingWindowList>
          )}
        </FloatingWindow>;
      })()}
      {certWindow && <FloatingWindow dir={ar ? "rtl" : "ltr"} title={`${labels.certificate} (${certificates.length})`} onClose={() => setCertWindow(false)} closeLabel={ar ? "إغلاق" : "Close"}>
        {certificatesError ? (
          <FloatingWindowEmpty>{labels.unavailableNote}</FloatingWindowEmpty>
        ) : certificates.length === 0 ? (
          <FloatingWindowEmpty>{labels.noCertificatesTitle} — {labels.noCertificatesCopy}</FloatingWindowEmpty>
        ) : (
          <FloatingWindowList>{certificates.map((certificate) => <FloatingWindowRow key={certificate.id} title={<CourseTitle titleEn={certificate.courseTitleEn} titleAr={certificate.courseTitleAr} />} meta={`${certificate.certificateNumber} · ${displayDate(certificate.issuedAt, locale)}`} href={`/certificates/${certificate.id}`} onNavigate={() => setCertWindow(false)} />)}</FloatingWindowList>
        )}
      </FloatingWindow>}
      {detailCourse && (() => {
        const title = ar ? detailCourse.title_ar : detailCourse.title_en;
        const description = (ar ? detailCourse.description_ar : detailCourse.description_en).trim();
        const continueHref = detailCourse.lessonSlug ? `/courses/${detailCourse.slug}/lessons/${detailCourse.lessonSlug}` : `/courses/${detailCourse.slug}`;
        const buttonText = detailCourse.status === "completed" ? (ar ? "مراجعة الدورة" : "Review Course") : detailCourse.progress > 0 ? (ar ? "متابعة التعلم" : "Continue") : (ar ? "ابدأ الدورة" : "Start Course");
        return <FloatingWindow dir={ar ? "rtl" : "ltr"} title={<CourseTitle titleEn={detailCourse.title_en} titleAr={detailCourse.title_ar} />} onClose={() => setDetailCourse(null)} closeLabel={ar ? "إغلاق" : "Close"}>
          {description ? <p>{description}</p> : <p>{ar ? "لم يضف ناشر الدورة وصفًا بعد." : "The course publisher has not added a description."}</p>}
          <div className="floating-window-progress" role="progressbar" aria-label={`${title} ${ar ? "التقدم" : "progress"}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={detailCourse.progress}><span style={{ width: `${detailCourse.progress}%` }} /></div>
          <div className="floating-window-facts">
            <span>{ar ? "التقدم" : "Progress"}: {detailCourse.progress}%</span>
            <span>{detailCourse.completedLessons} / {detailCourse.lessonCount} {ar ? "دروس مكتملة" : "lessons complete"}</span>
            <span>{detailCourse.resourceCount} {ar ? "مورد" : "resources"}</span>
            <span>{ar ? "الحالة" : "Status"}: {detailCourse.status === "completed" ? labels.completed : labels.inProgress}</span>
            <span>{ar ? "تاريخ التسجيل" : "Enrolled"}: {displayDate(detailCourse.enrolledAt, locale)}</span>
          </div>
          <FloatingWindowActions>
            <Link className="fw-primary" href={continueHref} onClick={() => setDetailCourse(null)}>{buttonText}</Link>
            <Link className="fw-secondary" href={`/courses/${detailCourse.slug}`} onClick={() => setDetailCourse(null)}>{ar ? "صفحة الدورة" : "Course page"}</Link>
          </FloatingWindowActions>
        </FloatingWindow>;
      })()}
    </div>
  );
}
