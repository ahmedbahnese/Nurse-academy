"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import {
  FloatingWindow,
  FloatingWindowActions,
  FloatingWindowEmpty,
  FloatingWindowList,
  FloatingWindowRow
} from "@/components/floating-window";
import { AccountAvatar } from "@/components/account-avatar";
import { AcademyStaffManager } from "@/components/academy-staff-manager";
import { signOutAction } from "@/app/auth/actions";
import type { AcademyCourseSummary, ManagedAcademyData } from "@/lib/academy-manager";
import styles from "./academy-manager-dashboard.module.css";

type Props = {
  academies: ManagedAcademyData[];
  loadError: boolean;
  isEnglish: boolean;
  userId: string;
  displayName: string;
  email: string;
};

type StatWindow = "academies" | "courses" | "students" | "pending" | null;
type IconName = "dashboard" | "book" | "chart" | "message" | "settings" | "logout" | "search" | "arrow" | "check" | "person" | "calendar" | "star";

function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  const paths: Record<IconName, ReactNode> = {
    dashboard: <><rect x="3" y="3" width="8" height="8" rx="2" /><rect x="13" y="3" width="8" height="5" rx="2" /><rect x="13" y="10" width="8" height="11" rx="2" /><rect x="3" y="13" width="8" height="8" rx="2" /></>,
    book: <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22z" /><path d="M4 5.5v14A2.5 2.5 0 0 1 6.5 17H20M8 7h8M8 11h7" /></>,
    chart: <><path d="M4 19V5M4 19h17" /><path d="m7 15 4-4 3 2 6-7" /><path d="M17 6h3v3" /></>,
    message: <><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H5l-2 2v-6A7.5 7.5 0 1 1 20 11.5Z" /><path d="M8 11h.01M12 11h.01M16 11h.01" /></>,
    settings: <><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.6a8 8 0 0 1-1.5.9l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.5-.9l-1.7.6-1.4-2.4 1.4-1.1a7 7 0 0 1 0-1.8l-1.4-1.1 1.4-2.4 1.7.6a8 8 0 0 1 1.5-.9l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.5.9l1.7-.6 1.4 2.4-1.4 1.1a7 7 0 0 1 0 1.8Z" /></>,
    logout: <><path d="M10 17l5-5-5-5M15 12H3" /><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" /></>,
    search: <><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.5 4.5" /></>,
    arrow: <><path d="M5 12h14M13 6l6 6-6 6" /></>,
    check: <><path d="m5 12 4 4L19 6" /></>,
    person: <><circle cx="12" cy="8" r="3.5" /><path d="M5 20c.6-3.4 3.2-5 7-5s6.4 1.6 7 5" /></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></>,
    star: <><path d="m12 3 2.8 5.8 6.4.9-4.6 4.5 1.1 6.4-5.7-3-5.7 3 1.1-6.4-4.6-4.5 6.4-.9z" /></>
  };
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" {...common}>{paths[name]}</svg>;
}

function courseTitle(course: AcademyCourseSummary, isEnglish: boolean): string {
  return (isEnglish ? course.titleEn || course.titleAr : course.titleAr || course.titleEn) || course.slug || course.id;
}

function academyName(academy: ManagedAcademyData["academy"], isEnglish: boolean): string {
  return (isEnglish ? academy.nameEn || academy.nameAr : academy.nameAr || academy.nameEn) || academy.slug || academy.id;
}

function statusLabel(status: string, isEnglish: boolean): string {
  if (status === "published") return isEnglish ? "Published" : "منشورة";
  if (status === "draft") return isEnglish ? "Draft" : "مسودة";
  if (status === "archived") return isEnglish ? "Archived" : "مؤرشفة";
  return status || (isEnglish ? "Unknown" : "غير معروفة");
}

function roleLabel(role: string, isEnglish: boolean): string {
  if (role === "owner") return isEnglish ? "Owner" : "مالك";
  if (role === "manager") return isEnglish ? "Manager" : "مدير";
  if (role === "admin") return isEnglish ? "Platform admin" : "مسؤول المنصة";
  return role || (isEnglish ? "Member" : "عضو");
}

/**
 * Academy manager dashboard (client) in the unified dashboard shell —
 * same sidebar / topbar / hero / stat cards / profile column as the
 * student and instructor dashboards. All rows come from the server page;
 * titles open draggable FloatingWindow detail views; the staff section
 * per academy is `AcademyStaffManager`.
 */
export function AcademyManagerDashboard({ academies, loadError, isEnglish, userId, displayName, email }: Props) {
  const [statWindow, setStatWindow] = useState<StatWindow>(null);
  const [detailAcademy, setDetailAcademy] = useState<ManagedAcademyData | null>(null);
  const [detailCourse, setDetailCourse] = useState<{ academy: ManagedAcademyData; course: AcademyCourseSummary } | null>(null);

  const totals = useMemo(() => {
    const courses = academies.reduce((sum, item) => sum + item.courses.length, 0);
    // A student enrolled in courses of two academies is counted once per
    // academy here; the per-academy numbers are exact, the sum is a total
    // across academies.
    const students = academies.reduce((sum, item) => sum + item.totalStudents, 0);
    const pending =
      academies.reduce((sum, item) => sum + item.pending.draftCourses + item.pending.draftExams + item.pending.ungradedSubmissions, 0);
    return { academies: academies.length, courses, students, pending };
  }, [academies]);

  const dir = isEnglish ? "ltr" as const : "rtl" as const;
  const closeLabel = isEnglish ? "Close" : "إغلاق";
  const safeName = displayName.trim() || email.split("@")[0] || (isEnglish ? "Academy manager" : "مدير الأكاديمية");

  const statCards: { id: Exclude<StatWindow, null>; label: string; value: number; tone: string; icon: IconName }[] = [
    { id: "academies", label: isEnglish ? "Managed academies" : "الأكاديميات المدارة", value: totals.academies, tone: "student-stat-lavender", icon: "dashboard" },
    { id: "courses", label: isEnglish ? "Courses" : "الدورات", value: totals.courses, tone: "student-stat-mint", icon: "book" },
    { id: "students", label: isEnglish ? "Enrolled students" : "الطلاب المسجلون", value: totals.students, tone: "student-stat-yellow", icon: "person" },
    { id: "pending", label: isEnglish ? "Pending items" : "العناصر المعلّقة", value: totals.pending, tone: "student-stat-pink", icon: "check" }
  ];

  const body = loadError ? (
    <div className="student-empty student-empty-error" role="alert">
      <h3>{isEnglish ? "Academy data could not be loaded" : "تعذرت قراءة بيانات الأكاديمية"}</h3>
      <p>{isEnglish ? "Please try again later. No academies have been hidden and no sample data is shown." : "يرجى المحاولة لاحقًا. لم تُخفَ أي أكاديمية ولم تُعرض بيانات تجريبية."}</p>
    </div>
  ) : academies.length === 0 ? (
    <div className="student-empty">
      <span className="student-empty-icon"><Icon name="book" size={24} /></span>
      <h3>{isEnglish ? "You do not manage any academy yet" : "لا تدير أي أكاديمية بعد"}</h3>
      <p>{isEnglish ? "Academies where you hold an owner or manager membership will appear here. If you manage an academy and it does not appear, the membership read permission may not be enabled yet — ask a platform admin to check it." : "ستظهر هنا الأكاديميات التي تحمل فيها عضوية مالك أو مدير. إذا كنت تدير أكاديمية ولا تظهر هنا، فقد تكون صلاحية قراءة العضويات غير مفعّلة بعد — اطلب من مسؤول المنصة مراجعتها."}</p>
      <Link href="/academies" className="student-primary-button">{isEnglish ? "Browse academies" : "تصفح الأكاديميات"}<Icon name="arrow" size={16} /></Link>
    </div>
  ) : (
    <div id="manager-academies">
      {academies.map((item) => {
        const academy = item.academy;
        const name = academyName(academy, isEnglish);
        const pendingTotal = item.pending.draftCourses + item.pending.draftExams + item.pending.ungradedSubmissions;
        return (
          <section key={academy.id} className={styles.academySection} aria-labelledby={`academy-${academy.id}`}>
            <div className={styles.academyHeader}>
              <div>
                <span className="section-kicker">{isEnglish ? "ACADEMY" : "الأكاديمية"}</span>
                <h2 id={`academy-${academy.id}`}>
                  <button type="button" className="instructor-course-title-button" onClick={() => setDetailAcademy(item)} aria-label={`${name} — ${isEnglish ? "view details" : "عرض التفاصيل"}`}>
                    {name}
                  </button>
                </h2>
                <p className={styles.academyMeta}>
                  <span className={styles.roleBadge}>{roleLabel(academy.role, isEnglish)}</span>
                  {academy.status && <span>{isEnglish ? "Status" : "الحالة"}: {statusLabel(academy.status, isEnglish)}</span>}
                  <span>{isEnglish ? `${item.courses.length} courses` : `${item.courses.length} دورة`}</span>
                  <span>{isEnglish ? `${item.totalStudents} students` : `${item.totalStudents} طالب`}</span>
                  <span>{isEnglish ? `${item.staff.length} staff` : `${item.staff.length} من الفريق`}</span>
                </p>
              </div>
              {academy.slug && (
                <Link className="button button-secondary button-small" href={`/academies/${academy.slug}`}>
                  {isEnglish ? "Public academy page" : "الصفحة العامة للأكاديمية"}
                </Link>
              )}
            </div>

            <div className={styles.subHeading}>
              <h3>{isEnglish ? "Courses" : "الدورات"}</h3>
              <span className={styles.count}>{item.courses.length}</span>
            </div>
            {item.courses.length === 0 ? (
              <div className="empty-state">
                <h2>{isEnglish ? "No courses linked yet" : "لا توجد دورات مرتبطة بعد"}</h2>
                <p>{isEnglish ? "Courses linked to this academy will appear here." : "ستظهر هنا الدورات المرتبطة بهذه الأكاديمية."}</p>
              </div>
            ) : (
              <div className="student-course-grid">
                {item.courses.map((course, index) => {
                  const title = courseTitle(course, isEnglish);
                  const pastel = ["mint", "lavender", "yellow", "pink", "sky"][index % 5];
                  return (
                    <article className="student-course-card" key={course.id}>
                      <div className={`student-course-art student-pastel-${pastel}`}><span className="student-course-art-symbol" aria-hidden="true"><Icon name="book" size={28} /></span><span className="student-course-category">{statusLabel(course.status, isEnglish)}</span><span className="student-course-decoration" aria-hidden="true" /></div>
                      <div className="student-course-card-body">
                        <div className="student-course-title-row"><h3><button type="button" className="student-course-title-button" onClick={() => setDetailCourse({ academy: item, course })} aria-label={`${title} — ${isEnglish ? "view details" : "عرض التفاصيل"}`}>{title}</button></h3></div>
                        <p className="student-course-description">{isEnglish ? (course.categoryEn || course.categoryAr || "Nursing education") : (course.categoryAr || course.categoryEn || "تعليم التمريض")}{course.levelAr ? ` · ${isEnglish ? course.levelEn || course.levelAr : course.levelAr}` : ""}</p>
                        <div className="student-course-facts">
                          <span><Icon name="person" size={14} />{course.activeEnrollments + course.completedEnrollments} {isEnglish ? "enrolled" : "مسجل"}</span>
                          <span><Icon name="check" size={14} />{course.ungradedSubmissions} {isEnglish ? "ungraded" : "بلا تصحيح"}</span>
                          <span><Icon name="calendar" size={14} />{course.draftExams} {isEnglish ? "draft exams" : "امتحان مسودة"}</span>
                        </div>
                        <div className="student-course-card-footer">
                          <span className="student-course-lesson-count">{name}</span>
                          {course.status === "published" && course.slug ? (
                            <Link href={`/courses/${course.slug}`} className="student-course-cta">{isEnglish ? "View course" : "عرض الدورة"}<Icon name="arrow" size={14} /></Link>
                          ) : (
                            <Link href={`/dashboard/instructor/courses/${course.id}`} className="student-course-cta">{isEnglish ? "Open builder" : "فتح المنشئ"}<Icon name="arrow" size={14} /></Link>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            <div className={styles.subHeading}>
              <h3>{isEnglish ? "Pending items" : "العناصر المعلّقة"}</h3>
              <span className={styles.count}>{pendingTotal}</span>
            </div>
            {pendingTotal === 0 ? (
              <p className={styles.pendingEmpty}>{isEnglish ? "Nothing pending in this academy." : "لا توجد عناصر معلّقة في هذه الأكاديمية."}</p>
            ) : (
              <ul className={styles.pendingList}>
                {item.pending.ungradedSubmissions > 0 && (
                  <li>{isEnglish
                    ? `${item.pending.ungradedSubmissions} assignment submissions awaiting grading`
                    : `${item.pending.ungradedSubmissions} تسليم واجب بانتظار التصحيح`}</li>
                )}
                {item.pending.draftExams > 0 && (
                  <li>{isEnglish
                    ? `${item.pending.draftExams} draft exams not published yet`
                    : `${item.pending.draftExams} امتحان مسودة لم يُنشر بعد`}</li>
                )}
                {item.pending.draftCourses > 0 && (
                  <li>{isEnglish
                    ? `${item.pending.draftCourses} draft courses not published yet`
                    : `${item.pending.draftCourses} دورة مسودة لم تُنشر بعد`}</li>
                )}
                {item.courses.filter((course) => course.ungradedSubmissions > 0).map((course) => (
                  <li key={`ungraded-${course.id}`}>
                    {courseTitle(course, isEnglish)} — {isEnglish ? `${course.ungradedSubmissions} ungraded` : `${course.ungradedSubmissions} بلا تصحيح`}
                  </li>
                ))}
                {item.courses.filter((course) => course.draftExams > 0).map((course) => (
                  <li key={`draft-exam-${course.id}`}>
                    {courseTitle(course, isEnglish)} — {isEnglish ? `${course.draftExams} draft exams` : `${course.draftExams} امتحان مسودة`}
                  </li>
                ))}
              </ul>
            )}

            <AcademyStaffManager
              academyId={academy.id}
              academyName={name}
              staff={item.staff}
              isEnglish={isEnglish}
            />
          </section>
        );
      })}
    </div>
  );

  return (
    <div className="student-dashboard academy-manager-dashboard" dir={dir}>
      <aside className="student-sidebar">
        <Link href="/dashboard" className="student-brand" aria-label="Nurse Academy">
          <span className="student-brand-mark" aria-hidden="true">N</span>
          <span><strong>Nurse Academy</strong><small>MANAGE · TEACH · GROW</small></span>
        </Link>
        <p className="student-nav-label">{isEnglish ? "ACADEMY MANAGER" : "إدارة الأكاديمية"}</p>
        <nav className="student-nav" aria-label={isEnglish ? "Academy manager navigation" : "تنقل مدير الأكاديمية"}>
          <Link href="/dashboard/academy-manager" aria-current="page"><Icon name="dashboard" />{isEnglish ? "Dashboard" : "لوحة التحكم"}</Link>
          <a href="#manager-academies"><Icon name="book" />{isEnglish ? "My academies" : "أكاديمياتي"}</a>
          <Link href="/academies"><Icon name="star" />{isEnglish ? "Academy directory" : "دليل الأكاديميات"}</Link>
          <Link href="/dashboard/messages"><Icon name="message" />{isEnglish ? "Messages" : "الرسائل"}</Link>
          <Link href="/account/settings"><Icon name="settings" />{isEnglish ? "Settings" : "الإعدادات"}</Link>
        </nav>
        <div className="student-sidebar-support-links">
          <Link href="/dashboard/support" className="student-support-card">
            <span className="student-support-art" aria-hidden="true"><em><Icon name="check" size={18} /></em></span>
            <span><strong>{isEnglish ? "Support" : "الدعم"}</strong><small>{isEnglish ? "Account and platform help" : "مساعدة الحساب والمنصة"}</small></span>
            <Icon name="arrow" size={16} />
          </Link>
          <Link href="/nurse-ai" className="student-support-card student-ai-support-card">
            <span className="student-support-art" aria-hidden="true"><em><Icon name="star" size={18} /></em></span>
            <span><strong>{isEnglish ? "AI Support" : "الدعم الذكي"}</strong><small>{isEnglish ? "Nurse AI guide" : "مساعد Nurse AI"}</small></span>
            <Icon name="arrow" size={16} />
          </Link>
        </div>
        <div className="student-sidebar-footer">
          <AccountAvatar userId={userId} name={safeName} className="student-avatar student-avatar-small" />
          <span className="student-mini-profile"><strong>{safeName}</strong><small>{isEnglish ? "Academy manager" : "مدير أكاديمية"}</small></span>
          <form action={signOutAction}><button type="submit" className="student-icon-button" aria-label={isEnglish ? "Sign out" : "تسجيل الخروج"} title={isEnglish ? "Sign out" : "تسجيل الخروج"}><Icon name="logout" size={17} /></button></form>
        </div>
      </aside>

      <div className="student-main">
        <header className="student-topbar">
          <div className="student-greeting"><span>{isEnglish ? "ACADEMY MANAGEMENT" : "إدارة الأكاديمية"}</span><strong>{isEnglish ? `Hello, ${safeName}` : `مرحبًا، ${safeName}`}</strong></div>
          <form className="student-search" action="/catalog" method="get">
            <label className="sr-only" htmlFor="manager-course-search">{isEnglish ? "Search courses…" : "ابحث في الدورات…"}</label>
            <Icon name="search" size={18} /><input id="manager-course-search" name="q" placeholder={isEnglish ? "Search courses…" : "ابحث في الدورات…"} />
          </form>
          <Link href="/account/settings" className="student-avatar student-avatar-top dashboard-account-link" aria-label={isEnglish ? "Account settings" : "إعدادات الحساب"} title={isEnglish ? "Account settings" : "إعدادات الحساب"}>
            <AccountAvatar userId={userId} name={safeName} className="account-avatar-nested" />
          </Link>
        </header>

        <h1 className="student-page-title">{isEnglish ? "Academy management" : "إدارة الأكاديمية"}</h1>
        <section className="student-hero" id="manager-overview" aria-label={isEnglish ? "Academy management" : "إدارة الأكاديمية"}>
          <div className="student-hero-copy"><span className="student-eyebrow">{isEnglish ? "MANAGE · TEACH · GROW" : "أدر · علّم · طوّر"}</span><h2>{isEnglish ? "Your academies, in one place" : "أكاديمياتك في مكان واحد"}</h2><p>{isEnglish ? "Courses, enrollments, pending items and staff — from real records only." : "الدورات والتسجيلات والعناصر المعلّقة والفريق — من السجلات الفعلية فقط."}</p><Link href="/academies" className="student-primary-button">{isEnglish ? "Browse academies" : "تصفح الأكاديميات"}<Icon name="arrow" size={16} /></Link></div>
          <div className="student-hero-art" aria-hidden="true"><div className="student-art-orbit" /><div className="student-art-book"><span /><span /><span /></div><div className="student-art-pencil" /><div className="student-art-plus">+</div><div className="student-art-spark">✦</div></div>
        </section>

        <section className="student-quick-stats" aria-label={isEnglish ? "Academy summary" : "ملخص الأكاديميات"}>
          {statCards.map((card) => (
            <button key={card.id} type="button" className={`student-quick-stat ${card.tone}`} onClick={() => setStatWindow(card.id)} aria-label={`${card.label}: ${card.value} — ${isEnglish ? "view details" : "عرض التفاصيل"}`}>
              <span className="student-stat-icon"><Icon name={card.icon} size={17} /></span>
              <div><strong>{card.value}</strong><small>{card.label}</small></div>
            </button>
          ))}
        </section>

        {body}
        <p className="student-data-note">{isEnglish ? "Only academies where this account holds an owner or manager membership are shown." : "تُعرض الأكاديميات التي يحمل فيها هذا الحساب عضوية مالك أو مدير فقط."}</p>
      </div>

      <aside className="student-profile-column">
        <section className="student-profile-card" aria-label={isEnglish ? "Manager profile and summary" : "ملف المدير والملخص"}>
          <div className="student-profile-cover"><span className="student-cover-cross cross-one">+</span><span className="student-cover-cross cross-two">✦</span><span className="student-cover-wave" /></div>
          <div className="student-profile-card-body"><div className="student-profile-summary"><AccountAvatar userId={userId} name={safeName} className="student-avatar student-avatar-large" /><Link href="/account/settings" className="student-edit-button">{isEnglish ? "Account settings" : "إعدادات الحساب"}</Link></div>
            <h2>{safeName}</h2><p className="student-profile-email" dir="ltr">{email}</p><span className="student-role-pill"><Icon name="person" size={13} />{isEnglish ? "Academy manager" : "مدير أكاديمية"}</span>
            <div className="student-profile-divider" />
            <div className="student-stats-grid">
              {statCards.map((card) => (
                <button key={card.id} type="button" className={`student-stat-card ${card.tone}`} onClick={() => setStatWindow(card.id)} aria-label={`${card.label}: ${card.value} — ${isEnglish ? "view details" : "عرض التفاصيل"}`}>
                  <span className="student-stat-icon"><Icon name={card.icon} size={17} /></span><strong>{card.value}</strong><small>{card.label}</small><span className="student-stat-hint">{isEnglish ? "View details" : "عرض التفاصيل"}</span>
                </button>
              ))}
            </div>
          </div>
        </section>
        <section className="student-badges-section" aria-labelledby="manager-pending-title"><div className="student-badges-heading"><div><span className="student-overline">{isEnglish ? "NEEDS ATTENTION" : "يحتاج انتباهًا"}</span><h2 id="manager-pending-title">{isEnglish ? "Pending items" : "العناصر المعلّقة"}</h2></div></div>
          {totals.pending === 0 ? (
            <div className="student-badges-empty"><span className="student-badges-empty-icon"><Icon name="check" size={18} /></span><p>{isEnglish ? "Nothing pending across your academies." : "لا توجد عناصر معلّقة في أكاديمياتك."}</p></div>
          ) : (
            <ul className="student-achievements-list">{academies.flatMap((item) => {
              const rows: { key: string; title: string; meta: string }[] = [];
              if (item.pending.ungradedSubmissions > 0) rows.push({ key: `${item.academy.id}-ungraded`, title: academyName(item.academy, isEnglish), meta: isEnglish ? `${item.pending.ungradedSubmissions} submissions awaiting grading` : `${item.pending.ungradedSubmissions} تسليم بانتظار التصحيح` });
              if (item.pending.draftExams > 0) rows.push({ key: `${item.academy.id}-exams`, title: academyName(item.academy, isEnglish), meta: isEnglish ? `${item.pending.draftExams} draft exams` : `${item.pending.draftExams} امتحان مسودة` });
              if (item.pending.draftCourses > 0) rows.push({ key: `${item.academy.id}-courses`, title: academyName(item.academy, isEnglish), meta: isEnglish ? `${item.pending.draftCourses} draft courses` : `${item.pending.draftCourses} دورة مسودة` });
              return rows;
            }).slice(0, 4).map((row) => <li key={row.key}><a href="#manager-academies" className="student-achievement-row b26-pending-link"><span className="student-achievement-icon"><Icon name="check" size={18} /></span><span><strong>{row.title}</strong><small>{row.meta}</small></span><Icon name="arrow" size={15} /></a></li>)}</ul>
          )}
        </section>
        <section className="student-privacy-note"><Icon name="check" size={15} /><p>{isEnglish ? "Access is limited to academies where this account holds an owner or manager membership." : "يقتصر الوصول على الأكاديميات التي يحمل فيها هذا الحساب عضوية مالك أو مدير."}</p></section>
      </aside>

      {statWindow && (
        <FloatingWindow dir={dir} title={`${statCards.find((card) => card.id === statWindow)?.label ?? ""} (${statCards.find((card) => card.id === statWindow)?.value ?? 0})`} onClose={() => setStatWindow(null)} closeLabel={closeLabel}>
          {statWindow === "academies" && (
            <FloatingWindowList>
              {academies.map((item) => (
                <FloatingWindowRow
                  key={item.academy.id}
                  title={academyName(item.academy, isEnglish)}
                  meta={`${item.courses.length} ${isEnglish ? "courses" : "دورة"} · ${item.totalStudents} ${isEnglish ? "students" : "طالب"}`}
                  href={item.academy.slug ? `/academies/${item.academy.slug}` : undefined}
                  onNavigate={() => setStatWindow(null)}
                />
              ))}
            </FloatingWindowList>
          )}
          {statWindow === "courses" && (
            <FloatingWindowList>
              {academies.flatMap((item) => item.courses.map((course) => ({ academy: item, course }))).map(({ academy, course }) => (
                <FloatingWindowRow
                  key={course.id}
                  title={courseTitle(course, isEnglish)}
                  meta={`${academyName(academy.academy, isEnglish)} · ${statusLabel(course.status, isEnglish)}`}
                  href={course.status === "published" && course.slug ? `/courses/${course.slug}` : undefined}
                  onNavigate={() => setStatWindow(null)}
                />
              ))}
            </FloatingWindowList>
          )}
          {statWindow === "students" && (
            <FloatingWindowList>
              {academies.map((item) => (
                <FloatingWindowRow
                  key={item.academy.id}
                  title={academyName(item.academy, isEnglish)}
                  meta={isEnglish ? `${item.totalStudents} enrolled students` : `${item.totalStudents} طالب مسجل`}
                />
              ))}
              <FloatingWindowEmpty>
                {isEnglish
                  ? "Student names are not listed here; enrollment counts come from real enrollment rows."
                  : "لا تُعرض أسماء الطلاب هنا؛ الأعداد من سجلات التسجيل الفعلية."}
              </FloatingWindowEmpty>
            </FloatingWindowList>
          )}
          {statWindow === "pending" && (
            totals.pending === 0 ? (
              <FloatingWindowEmpty>{isEnglish ? "Nothing pending." : "لا توجد عناصر معلّقة."}</FloatingWindowEmpty>
            ) : (
              <FloatingWindowList>
                {academies.flatMap((item) => {
                  const rows: { key: string; title: string; meta: string }[] = [];
                  if (item.pending.ungradedSubmissions > 0) rows.push({ key: `${item.academy.id}-ungraded`, title: academyName(item.academy, isEnglish), meta: isEnglish ? `${item.pending.ungradedSubmissions} submissions awaiting grading` : `${item.pending.ungradedSubmissions} تسليم بانتظار التصحيح` });
                  if (item.pending.draftExams > 0) rows.push({ key: `${item.academy.id}-exams`, title: academyName(item.academy, isEnglish), meta: isEnglish ? `${item.pending.draftExams} draft exams` : `${item.pending.draftExams} امتحان مسودة` });
                  if (item.pending.draftCourses > 0) rows.push({ key: `${item.academy.id}-courses`, title: academyName(item.academy, isEnglish), meta: isEnglish ? `${item.pending.draftCourses} draft courses` : `${item.pending.draftCourses} دورة مسودة` });
                  return rows;
                }).map((row) => (
                  <FloatingWindowRow key={row.key} title={row.title} meta={row.meta} />
                ))}
              </FloatingWindowList>
            )
          )}
        </FloatingWindow>
      )}

      {detailAcademy && (
        <FloatingWindow dir={dir} title={academyName(detailAcademy.academy, isEnglish)} onClose={() => setDetailAcademy(null)} closeLabel={closeLabel}>
          <div className="floating-window-facts">
            <span>{isEnglish ? "Role" : "الدور"}: {roleLabel(detailAcademy.academy.role, isEnglish)}</span>
            {detailAcademy.academy.status && <span>{isEnglish ? "Status" : "الحالة"}: {statusLabel(detailAcademy.academy.status, isEnglish)}</span>}
            <span>{isEnglish ? `${detailAcademy.courses.length} courses` : `${detailAcademy.courses.length} دورة`}</span>
            <span>{isEnglish ? `${detailAcademy.totalStudents} students` : `${detailAcademy.totalStudents} طالب`}</span>
            <span>{isEnglish ? `${detailAcademy.staff.length} staff` : `${detailAcademy.staff.length} من الفريق`}</span>
          </div>
          <p>{isEnglish ? (detailAcademy.academy.descriptionEn || detailAcademy.academy.descriptionAr || "No academy description has been added yet.") : (detailAcademy.academy.descriptionAr || detailAcademy.academy.descriptionEn || "لم تُضف نبذة لهذه الأكاديمية بعد.")}</p>
          <FloatingWindowActions>
            {detailAcademy.academy.slug && (
              <Link className="fw-primary" href={`/academies/${detailAcademy.academy.slug}`} onClick={() => setDetailAcademy(null)}>
                {isEnglish ? "Public academy page" : "الصفحة العامة للأكاديمية"}
              </Link>
            )}
          </FloatingWindowActions>
        </FloatingWindow>
      )}

      {detailCourse && (
        <FloatingWindow dir={dir} title={courseTitle(detailCourse.course, isEnglish)} onClose={() => setDetailCourse(null)} closeLabel={closeLabel}>
          <div className="floating-window-facts">
            <span>{isEnglish ? "Status" : "الحالة"}: {statusLabel(detailCourse.course.status, isEnglish)}</span>
            <span>{isEnglish ? "Category" : "التصنيف"}: {isEnglish ? (detailCourse.course.categoryEn || detailCourse.course.categoryAr || "—") : (detailCourse.course.categoryAr || detailCourse.course.categoryEn || "—")}</span>
            {detailCourse.course.levelAr && <span>{isEnglish ? "Level" : "المستوى"}: {isEnglish ? (detailCourse.course.levelEn || detailCourse.course.levelAr) : detailCourse.course.levelAr}</span>}
            <span>{isEnglish ? "Academy" : "الأكاديمية"}: {academyName(detailCourse.academy.academy, isEnglish)}</span>
          </div>
          <p>
            {isEnglish
              ? `${detailCourse.course.activeEnrollments} active enrollments · ${detailCourse.course.completedEnrollments} completed · ${detailCourse.course.ungradedSubmissions} submissions awaiting grading · ${detailCourse.course.draftExams} draft exams`
              : `${detailCourse.course.activeEnrollments} تسجيل نشط · ${detailCourse.course.completedEnrollments} مكتمل · ${detailCourse.course.ungradedSubmissions} تسليم بانتظار التصحيح · ${detailCourse.course.draftExams} امتحان مسودة`}
          </p>
          <FloatingWindowActions>
            {detailCourse.course.status === "published" && detailCourse.course.slug && (
              <Link className="fw-primary" href={`/courses/${detailCourse.course.slug}`} onClick={() => setDetailCourse(null)}>
                {isEnglish ? "View course" : "عرض الدورة"}
              </Link>
            )}
            <Link className="fw-secondary" href={`/dashboard/instructor/courses/${detailCourse.course.id}`} onClick={() => setDetailCourse(null)}>
              {isEnglish ? "Open course builder" : "فتح المنشئ"}
            </Link>
          </FloatingWindowActions>
        </FloatingWindow>
      )}
    </div>
  );
}
