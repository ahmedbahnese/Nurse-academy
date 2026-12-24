"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AccountAvatar } from "@/components/account-avatar";
import { FloatingWindow, FloatingWindowActions, FloatingWindowEmpty, FloatingWindowList, FloatingWindowRow } from "@/components/floating-window";
import { CourseTitle } from "@/components/course-title";
import { ConfirmDialog } from "@/components/admin-confirm-dialog";
import { useLanguage } from "@/components/language-provider";
import { DashboardActions } from "@/components/dashboard-controls";
import { updatePreferredLanguageAction } from "@/app/account/settings/actions";
import { signOutAction } from "@/app/auth/actions";
import { createCourseAction, deleteCourseAction, saveCourseTeachersAction, updateCourseAction, updateUserRoleAction } from "@/app/admin/actions";
import type { AdminUser, ManagedCourse } from "@/lib/supabase/types";

type Assignment = { course_id: string; teacher_id: string };

type IconName = "dashboard" | "users" | "book" | "shield" | "message" | "settings" | "logout" | "search" | "arrow" | "check" | "star";

function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  const paths: Record<IconName, React.ReactNode> = {
    dashboard: <><rect x="3" y="3" width="8" height="8" rx="2" /><rect x="13" y="3" width="8" height="5" rx="2" /><rect x="13" y="10" width="8" height="11" rx="2" /><rect x="3" y="13" width="8" height="8" rx="2" /></>,
    users: <><circle cx="9" cy="8" r="3" /><path d="M3 20c.4-3.5 2.4-5 6-5s5.6 1.5 6 5M16 5.5a3 3 0 0 1 0 5.8M18 15c1.8.7 2.8 2.3 3 5" /></>,
    book: <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22z" /><path d="M4 5.5v14A2.5 2.5 0 0 1 6.5 17H20M8 7h8M8 11h7" /></>,
    shield: <><path d="M12 3 5 6v5c0 5 3.5 8 7 9 3.5-1 7-4 7-9V6z" /><path d="m9 12 2 2 4-4" /></>,
    message: <><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H5l-2 2v-6A7.5 7.5 0 1 1 20 11.5Z" /><path d="M8 11h.01M12 11h.01M16 11h.01" /></>,
    settings: <><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.6a8 8 0 0 1-1.5.9l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.5-.9l-1.7.6-1.4-2.4 1.4-1.1a7 7 0 0 1 0-1.8l-1.4-1.1 1.4-2.4 1.7.6a8 8 0 0 1 1.5-.9l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.5.9l1.7-.6 1.4 2.4-1.4 1.1a7 7 0 0 1 0 1.8Z" /></>,
    logout: <><path d="M10 17l5-5-5-5M15 12H3" /><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" /></>,
    search: <><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.5 4.5" /></>,
    arrow: <><path d="M5 12h14M13 6l6 6-6 6" /></>,
    check: <><path d="m5 12 4 4L19 6" /></>,
    star: <><path d="m12 3 2.8 5.8 6.4.9-4.6 4.5 1.1 6.4-5.7-3-5.7 3 1.1-6.4-4.6-4.5 6.4-.9z" /></>
  };
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" {...common}>{paths[name]}</svg>;
}

export function AdminPanel({ users, courses, assignments, status = "", loadError = false, currentAdmin }: { users: AdminUser[]; courses: ManagedCourse[]; assignments: Assignment[]; status?: string; loadError?: boolean; currentAdmin: { id: string; email: string; displayName: string; preferredLanguage: "ar" | "en" } }) {
  const { locale, setLocale } = useLanguage();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [breakdown, setBreakdown] = useState<"students" | "teachers" | "courses" | "published" | null>(null);
  const [detailCourse, setDetailCourse] = useState<ManagedCourse | null>(null);
  // Pending confirmations for sensitive actions. Nothing is submitted
  // while a dialog is open; confirming resubmits the original form
  // (confirmed*Ref lets that one submission through the onSubmit guard).
  const [pendingRole, setPendingRole] = useState<{ user: AdminUser; nextRole: "student" | "teacher"; currentRole: "student" | "teacher" } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<ManagedCourse | null>(null);
  const roleFormRefs = useRef(new Map<string, HTMLFormElement>());
  const deleteFormRefs = useRef(new Map<string, HTMLFormElement>());
  const confirmedRoleRef = useRef<string | null>(null);
  const confirmedDeleteRef = useRef<string | null>(null);
  const [languagePending, startLanguageTransition] = useTransition();
  useEffect(() => setLocale(currentAdmin.preferredLanguage), [currentAdmin.preferredLanguage, setLocale]);
  const ar = locale === "ar";
  const copy = ar
    ? { title: "إدارة Nurse Academy", users: "المستخدمون", courses: "الدورات", add: "إضافة دورة", nameAr: "العنوان بالعربية", nameEn: "العنوان بالإنجليزية", slug: "الرابط المختصر (slug)", descAr: "الوصف بالعربية", descEn: "الوصف بالإنجليزية", catAr: "التصنيف بالعربية", catEn: "التصنيف بالإنجليزية", levelAr: "المستوى العربي", levelEn: "المستوى الإنجليزي", status: "الحالة", save: "حفظ التغييرات", create: "إنشاء الدورة", assign: "المدرسون المسندون", saveAssign: "حفظ الإسناد", role: "الدور", student: "طالب", teacher: "مدرس", admin: "مدير — محمي", email: "البريد الإلكتروني", displayName: "الاسم", updated: "تم الحفظ.", deleted: "حُذفت الدورة.", roleSaved: "تم تحديث الدور.", assignSaved: "تم تحديث الإسناد.", publishIncomplete: "لا يمكن نشر الدورة قبل اكتمال جميع الدروس ونشرها بالمحتوى العربي والإنجليزي.", invalid: "البيانات غير مكتملة أو غير صالحة.", error: "تعذر تنفيذ العملية. تحقق من البيانات أو أعد المحاولة.", emptyUsers: "لا يوجد مستخدمون مسجلون حتى الآن.", emptyCourses: "لا توجد دورات في قاعدة البيانات.", confirmRoleTitle: "تأكيد تغيير الدور", confirmRole: "تأكيد التغيير", confirmDeleteTitle: "تأكيد حذف الدورة", confirmDeleteButton: "حذف نهائي", cancel: "إلغاء", searchCourse: "عرض التفاصيل", builder: "إدارة الأقسام والدروس" }
    : { title: "Manage Nurse Academy", users: "Users", courses: "Courses", add: "Add a course", nameAr: "Arabic title", nameEn: "English title", slug: "URL slug", descAr: "Arabic description", descEn: "English description", catAr: "Arabic category", catEn: "English category", levelAr: "Arabic level", levelEn: "English level", status: "Status", save: "Save changes", create: "Create course", assign: "Assigned teachers", saveAssign: "Save assignments", role: "Role", student: "Student", teacher: "Teacher", admin: "Admin — protected", email: "Email", displayName: "Name", updated: "Saved.", deleted: "Course deleted.", roleSaved: "Role updated.", assignSaved: "Assignments updated.", publishIncomplete: "The course cannot be published until every lesson is published with Arabic and English content.", invalid: "Some required data is missing or invalid.", error: "The operation failed. Check the data and try again.", emptyUsers: "No users have registered yet.", emptyCourses: "There are no courses in the database yet.", confirmRoleTitle: "Confirm role change", confirmRole: "Confirm change", confirmDeleteTitle: "Confirm course deletion", confirmDeleteButton: "Delete permanently", cancel: "Cancel", searchCourse: "View details", builder: "Manage sections and lessons" };

  const notice = status === "course-saved" ? copy.updated : status === "course-deleted" ? copy.deleted : status === "role-saved" ? copy.roleSaved : status === "assignment-saved" ? copy.assignSaved : status === "publish-incomplete" ? copy.publishIncomplete : status ? (status.startsWith("invalid") ? copy.invalid : copy.error) : "";
  const teachers = users.filter((user) => user.roles.includes("teacher") && !user.roles.includes("admin"));
  const students = users.filter((user) => user.roles.includes("student"));
  const publishedCourses = courses.filter((course) => course.status === "published");
  const needle = query.trim().toLocaleLowerCase(ar ? "ar" : "en");
  const visibleUsers = users.filter((user) => `${user.display_name} ${user.email}`.toLocaleLowerCase(ar ? "ar" : "en").includes(needle));
  const visibleCourses = courses.filter((course) => `${course.title_ar} ${course.title_en} ${course.slug}`.toLocaleLowerCase(ar ? "ar" : "en").includes(needle));
  const statuses = ["draft", "published", "archived"] as const;
  const localStatus = (value: string) => ar ? ({ draft: "مسودة", published: "منشورة", archived: "مؤرشفة" }[value] ?? value) : value;
  const safeName = currentAdmin.displayName.trim() || currentAdmin.email;
  const dataUnavailable = ar ? "تعذر تحميل بيانات الإدارة من قاعدة البيانات. لم تُستبدل البيانات غير المتاحة بحالة فارغة أو سجلات تجريبية؛ حاول مرة أخرى لاحقًا." : "Administrator data could not be loaded from the database. Unavailable data is not presented as empty or replaced with sample records; try again later.";

  function toggleLanguageAction() {
    const current: "ar" | "en" = ar ? "ar" : "en";
    const next: "ar" | "en" = ar ? "en" : "ar";
    setLocale(next);
    startLanguageTransition(async () => {
      const saved = await updatePreferredLanguageAction(next);
      if (!saved) setLocale(current);
      else router.refresh();
    });
  }

  return (
    <div className="student-dashboard admin-dashboard" dir={ar ? "rtl" : "ltr"}>
      <aside className="student-sidebar" aria-label={ar ? "التنقل الإداري" : "Administration navigation"}>
        <Link href="/" className="student-brand"><span className="student-brand-mark" aria-hidden="true">N</span><span><strong>Nurse Academy</strong><small>LEARN · CARE · EXCEL</small></span></Link>
        <p className="student-nav-label">{ar ? "إدارة المنصة" : "PLATFORM ADMIN"}</p>
        <nav className="student-nav">
          <a href="#overview" aria-current="page"><Icon name="dashboard" />{ar ? "نظرة عامة" : "Overview"}</a>
          <a href="#users"><Icon name="users" />{ar ? "المستخدمون" : "Users"}</a>
          <a href="#courses"><Icon name="book" />{ar ? "الدورات" : "Courses"}</a>
          <Link href="/admin/control"><Icon name="dashboard" />{ar ? "لوحة التحكم الكاملة" : "Complete control hub"}</Link>
          <Link href="/admin/platform"><Icon name="shield" />{ar ? "رقابة المنصة" : "Platform oversight"}</Link>
          <Link href="/admin/contact-messages"><Icon name="message" />{ar ? "رسائل التواصل" : "Contact messages"}</Link>
          <Link href="/admin/website-cms"><Icon name="settings" />{ar ? "إدارة محتوى الموقع" : "Website CMS"}</Link>
          <Link href="/dashboard/messages"><Icon name="message" />{ar ? "الرسائل" : "Messages"}</Link>
          <Link href="/account/settings"><Icon name="settings" />{ar ? "الإعدادات" : "Settings"}</Link>
        </nav>
        <div className="student-sidebar-support-links">
          <Link href="/dashboard/support" className="student-support-card">
            <span className="student-support-art" aria-hidden="true"><em><Icon name="check" size={18} /></em></span>
            <span><strong>{ar ? "الدعم" : "Support"}</strong><small>{ar ? "مساعدة الحساب والمنصة" : "Account and platform help"}</small></span>
            <Icon name="arrow" size={16} />
          </Link>
          <Link href="/nurse-ai" className="student-support-card student-ai-support-card">
            <span className="student-support-art" aria-hidden="true"><em><Icon name="check" size={18} /></em></span>
            <span><strong>{ar ? "الدعم الذكي" : "AI Support"}</strong><small>{ar ? "مساعد Nurse AI" : "Nurse AI guide"}</small></span>
            <Icon name="arrow" size={16} />
          </Link>
        </div>
        <div className="student-sidebar-footer">
          <AccountAvatar userId={currentAdmin.id} name={safeName} className="student-avatar student-avatar-small" />
          <span className="student-mini-profile"><strong>{safeName}</strong><small>{ar ? "مسؤول المنصة" : "Platform admin"}</small></span>
          <form action={signOutAction}><button type="submit" className="student-icon-button" aria-label={ar ? "تسجيل الخروج" : "Sign out"} title={ar ? "Sign out" : "تسجيل الخروج"}><Icon name="logout" size={17} /></button></form>
        </div>
      </aside>
      <div className="student-main" dir={ar ? "rtl" : "ltr"}>
      <header className="student-topbar">
        <div className="student-greeting"><span>{ar ? "مساحة إدارة المنصة" : "PLATFORM ADMINISTRATION"}</span><strong>{ar ? `مرحبًا، ${safeName}` : `Hello, ${safeName}`}</strong></div>
        <label className="student-search"><Icon name="search" size={18} /><span className="sr-only">{ar ? "ابحث في المستخدمين والدورات" : "Search users and courses"}</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={ar ? "بحث في المستخدمين والدورات…" : "Search users and courses…"} /></label>
        <DashboardActions userId={currentAdmin.id} name={safeName} locale={ar ? "ar" : "en"} languagePending={languagePending} onToggleLanguageAction={toggleLanguageAction} />
      </header>
      <h1 className="student-page-title">{copy.title}</h1>
      <section className="student-hero" id="overview" aria-label={copy.title}>
        <div className="student-hero-copy"><span className="student-eyebrow">{ar ? "إدارة المنصة" : "PLATFORM ADMINISTRATION"}</span><h2>{copy.title}</h2><p>{ar ? "إدارة المستخدمين والدورات الحالية. اضغط على أي بطاقة إحصائية لعرض تفاصيلها." : "Manage current users and courses. Tap any stat card to see its breakdown."}</p><a href="#users" className="student-primary-button">{ar ? "إدارة المستخدمين" : "Manage users"}<Icon name="arrow" size={16} /></a></div>
        <div className="student-hero-art" aria-hidden="true"><div className="student-art-orbit" /><div className="student-art-book"><span /><span /><span /></div><div className="student-art-pencil" /><div className="student-art-plus">+</div><div className="student-art-spark">✦</div></div>
      </section>
      <section className="admin-role-preview" aria-labelledby="admin-role-preview-title"><div><p className="section-kicker">{ar ? "افتح اللوحة الحقيقية — ببيانات حقيقية" : "OPEN THE REAL DASHBOARD — REAL DATA"}</p><h2 id="admin-role-preview-title">{ar ? "عرض المنصة بدور" : "View the platform as a role"}</h2><p>{ar ? "اضغط أي دور لفتح لوحته الحقيقية ببياناتها الحقيقية — لوحة الطالب أو المدرس أو مدير الأكاديمية. حسابك يبقى حساب المدير ولا ننتحل أي مستخدم آخر؛ المعاينة تقيّد العرض بدور واحد فقط، وتنتهي من الشريط الظاهر أعلى الصفحة أو بعد 8 ساعات." : "Open any role's real dashboard with its real data — student, instructor, or academy manager. Your account stays the administrator account and no other user is impersonated; the preview narrows the view to one role only, and ends from the strip at the top of the page or after 8 hours."}</p></div><div className="admin-role-preview-links"><Link href="/admin/preview/student">{ar ? "الطالب" : "Student"}</Link><Link href="/admin/preview/academy-manager">{ar ? "مدير الأكاديمية" : "Academy manager"}</Link><Link href="/admin/preview/academy-instructor">{ar ? "مدرس أكاديمية" : "Academy instructor"}</Link><Link href="/admin/preview/independent-instructor">{ar ? "مدرس مستقل" : "Independent instructor"}</Link></div></section>
      <div className="student-quick-stats" aria-label={ar ? "ملخص أعداد قاعدة البيانات" : "Database count summary"}>
        <button type="button" className="student-quick-stat student-stat-lavender" onClick={() => setBreakdown("students")} aria-label={ar ? `الطلاب: ${loadError ? "غير متاح" : students.length} — عرض التفاصيل` : `Students: ${loadError ? "unavailable" : students.length} — view details`} disabled={loadError}><span className="student-stat-icon"><Icon name="users" size={17} /></span><div><strong>{loadError ? "—" : students.length}</strong><small>{ar ? "الطلاب" : "Students"}</small><span className="student-stat-hint">{ar ? "عرض التفاصيل ←" : "View details →"}</span></div></button>
        <button type="button" className="student-quick-stat student-stat-mint" onClick={() => setBreakdown("teachers")} aria-label={ar ? `المدرسون: ${loadError ? "غير متاح" : teachers.length} — عرض التفاصيل` : `Instructors: ${loadError ? "unavailable" : teachers.length} — view details`} disabled={loadError}><span className="student-stat-icon"><Icon name="check" size={17} /></span><div><strong>{loadError ? "—" : teachers.length}</strong><small>{ar ? "المدرسون" : "Instructors"}</small><span className="student-stat-hint">{ar ? "عرض التفاصيل ←" : "View details →"}</span></div></button>
        <button type="button" className="student-quick-stat student-stat-yellow" onClick={() => setBreakdown("courses")} aria-label={ar ? `إجمالي الدورات: ${loadError ? "غير متاح" : courses.length} — عرض التفاصيل` : `Total courses: ${loadError ? "unavailable" : courses.length} — view details`} disabled={loadError}><span className="student-stat-icon"><Icon name="book" size={17} /></span><div><strong>{loadError ? "—" : courses.length}</strong><small>{ar ? "إجمالي الدورات" : "Total courses"}</small><span className="student-stat-hint">{ar ? "عرض التفاصيل ←" : "View details →"}</span></div></button>
        <button type="button" className="student-quick-stat student-stat-pink" onClick={() => setBreakdown("published")} aria-label={ar ? `الدورات المنشورة: ${loadError ? "غير متاح" : publishedCourses.length} — عرض التفاصيل` : `Published courses: ${loadError ? "unavailable" : publishedCourses.length} — view details`} disabled={loadError}><span className="student-stat-icon"><Icon name="shield" size={17} /></span><div><strong>{loadError ? "—" : publishedCourses.length}</strong><small>{ar ? "الدورات المنشورة" : "Published courses"}</small><span className="student-stat-hint">{ar ? "عرض التفاصيل ←" : "View details →"}</span></div></button>
      </div>
      {loadError && <p className="empty-state admin-load-error" role="alert">{dataUnavailable}</p>}
      {notice && <p className="form-message" role="status">{notice}</p>}

      <section className="admin-section" id="users" aria-labelledby="users-title">
        <div className="admin-section-heading"><div><p className="section-kicker">01</p><h2 id="users-title">{copy.users} <span className="count-pill">{loadError ? "—" : users.length}</span></h2></div></div>
        {loadError ? <p className="empty-state admin-load-error" role="alert">{dataUnavailable}</p> : visibleUsers.length ? <div className="admin-list">
          {visibleUsers.map((user) => {
            const isAdmin = user.roles.includes("admin");
            const currentRole = user.roles.includes("teacher") ? "teacher" : "student";
            return <article className="admin-user-card" key={user.id}>
              <div className="admin-user-info"><strong>{user.display_name || (ar ? "بلا اسم" : "No name")}</strong><span dir="ltr">{user.email}</span></div>
              <div className="admin-user-role">{isAdmin ? <span className="status-pill status-admin">{copy.admin}</span> : <form action={updateUserRoleAction} className="inline-admin-form" ref={(el) => { if (el) roleFormRefs.current.set(user.id, el); else roleFormRefs.current.delete(user.id); }} onSubmit={(event) => {
                // Role changes (which also revoke the other role) need an
                // explicit confirmation — never submit on first click.
                if (confirmedRoleRef.current === user.id) { confirmedRoleRef.current = null; return; }
                event.preventDefault();
                const nextRole = new FormData(event.currentTarget).get("role");
                if (nextRole === currentRole || (nextRole !== "student" && nextRole !== "teacher")) return;
                setPendingRole({ user, nextRole, currentRole });
              }}><input type="hidden" name="user_id" value={user.id} /><label className="sr-only" htmlFor={`role-${user.id}`}>{copy.role}</label><select id={`role-${user.id}`} name="role" defaultValue={currentRole}><option value="student">{copy.student}</option><option value="teacher">{copy.teacher}</option></select><button className="button button-secondary button-small" type="submit">{ar ? "حفظ الدور" : "Save role"}</button></form>}</div>
            </article>;
          })}
        </div> : <div className="empty-state">{users.length ? (ar ? "لا توجد حسابات تطابق البحث." : "No accounts match this search.") : copy.emptyUsers}</div>}
      </section>

      <section className="admin-section" id="courses" aria-labelledby="courses-title">
        <div className="admin-section-heading"><div><p className="section-kicker">02</p><h2 id="courses-title">{copy.courses} <span className="count-pill">{loadError ? "—" : courses.length}</span></h2></div><Link href="/admin/quick-course" className="button button-secondary button-small">{ar ? "إنشاء كورس سريع — لصق قائمة مواضيع" : "Quick course — paste a topic list"}</Link></div>
        {!loadError && <form action={createCourseAction} className="admin-course-form detail-card">
          <h3>{copy.add}</h3>
          <div className="form-grid">
            <Field label={copy.nameAr} name="title_ar" required />
            <Field label={copy.nameEn} name="title_en" required />
            <Field label={copy.slug} name="slug" required pattern="[a-z0-9]+(-[a-z0-9]+)*" />
            <Field label={copy.catAr} name="category_ar" />
            <Field label={copy.catEn} name="category_en" />
            <Field label={copy.levelAr} name="level_ar" />
            <Field label={copy.levelEn} name="level_en" />
            <Field label={copy.descAr} name="description_ar" multiline />
            <Field label={copy.descEn} name="description_en" multiline />
            <div className="form-field"><label htmlFor="new-status">{copy.status}</label><select id="new-status" name="status" defaultValue="draft">{statuses.map((value) => <option key={value} value={value}>{localStatus(value)}</option>)}</select></div>
          </div>
          <button className="button button-primary" type="submit">{copy.create}</button>
        </form>}

        {loadError ? <p className="empty-state admin-load-error" role="alert">{dataUnavailable}</p> : visibleCourses.length ? <div className="admin-course-list">
          {visibleCourses.map((course) => {
            const selectedTeacherIds = assignments.filter((item) => item.course_id === course.id).map((item) => item.teacher_id);
            return <article className="admin-course-card" key={course.id}>
              <form action={updateCourseAction} className="admin-course-form detail-card">
                <input type="hidden" name="course_id" value={course.id} />
                <div className="admin-course-card-heading"><h3><CourseTitle titleEn={course.title_en} titleAr={course.title_ar} /></h3><span className={`status-pill status-${course.status}`}>{localStatus(course.status)}</span></div>
                <div className="form-grid">
                  <Field label={copy.nameAr} name="title_ar" defaultValue={course.title_ar} required />
                  <Field label={copy.nameEn} name="title_en" defaultValue={course.title_en} required />
                  <Field label={copy.slug} name="slug" defaultValue={course.slug} required pattern="[a-z0-9]+(-[a-z0-9]+)*" />
                  <Field label={copy.catAr} name="category_ar" defaultValue={course.category_ar} />
                  <Field label={copy.catEn} name="category_en" defaultValue={course.category_en} />
                  <Field label={copy.levelAr} name="level_ar" defaultValue={course.level_ar} />
                  <Field label={copy.levelEn} name="level_en" defaultValue={course.level_en} />
                  <Field label={copy.descAr} name="description_ar" defaultValue={course.description_ar} multiline />
                  <Field label={copy.descEn} name="description_en" defaultValue={course.description_en} multiline />
                  <div className="form-field"><label htmlFor={`status-${course.id}`}>{copy.status}</label><select id={`status-${course.id}`} name="status" defaultValue={course.status}>{statuses.map((value) => <option key={value} value={value}>{localStatus(value)}</option>)}</select></div>
                </div>
                <div className="admin-form-actions"><button className="button button-primary" type="submit">{copy.save}</button><button type="button" className="button button-secondary button-small" onClick={() => setDetailCourse(course)}>{ar ? "عرض التفاصيل" : "View details"}</button><Link className="text-link" href={`/dashboard/instructor/courses/${course.id}`}>{copy.builder}</Link>{course.status === "published" && <Link className="text-link" href={`/courses/${course.slug}`}>{copy.searchCourse}</Link>}</div>
              </form>
              <form action={saveCourseTeachersAction} className="teacher-assignment-form detail-card">
                <input type="hidden" name="course_id" value={course.id} />
                <div className="form-field"><label htmlFor={`teachers-${course.id}`}>{copy.assign}</label><select id={`teachers-${course.id}`} name="teacher_ids" multiple size={Math.min(4, Math.max(2, teachers.length))} defaultValue={selectedTeacherIds}>{teachers.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.display_name || teacher.email}</option>)}</select><small>{ar ? "يُسند المدرسون إلى هذه الدورة فقط بعد منحهم دور مدرس." : "Only users with the teacher role can be assigned."}</small></div>
                <button className="button button-secondary button-small" type="submit">{copy.saveAssign}</button>
              </form>
              <form action={deleteCourseAction} className="admin-delete-form" ref={(el) => { if (el) deleteFormRefs.current.set(course.id, el); else deleteFormRefs.current.delete(course.id); }} onSubmit={(event) => {
                // Deletes need an explicit confirmation — never submit on first click.
                if (confirmedDeleteRef.current === course.id) { confirmedDeleteRef.current = null; return; }
                event.preventDefault();
                setPendingDelete(course);
              }}><input type="hidden" name="course_id" value={course.id} /><button className="button button-danger button-small" type="submit">{ar ? "حذف الدورة" : "Delete course"}</button></form>
            </article>;
          })}
        </div> : <div className="empty-state">{courses.length ? (ar ? "لا توجد دورات تطابق البحث." : "No courses match this search.") : copy.emptyCourses}</div>}
      </section>
      </div>
      <aside className="student-profile-column" aria-label={ar ? "الملف الشخصي للمسؤول" : "Administrator profile"}>
        <section className="student-profile-card">
          <div className="student-profile-cover"><span className="student-cover-cross cross-one">+</span><span className="student-cover-cross cross-two">✦</span><span className="student-cover-wave" /></div>
          <div className="student-profile-card-body"><div className="student-profile-summary"><AccountAvatar userId={currentAdmin.id} name={currentAdmin.displayName || currentAdmin.email} className="student-avatar student-avatar-large" /><Link href="/account/settings" className="student-edit-button">{ar ? "إعدادات الحساب" : "Account settings"}</Link></div>
            <h2>{currentAdmin.displayName || (ar ? "المسؤول" : "Administrator")}</h2><p className="student-profile-email" dir="ltr">{currentAdmin.email}</p><span className="student-role-pill"><Icon name="shield" size={13} />{ar ? "مسؤول موثق" : "Verified administrator"}</span>
            <div className="student-profile-divider" />
            <div className="student-stats-grid">
              <button type="button" className="student-stat-card student-stat-lavender" onClick={() => setBreakdown("students")} disabled={loadError}><span className="student-stat-icon"><Icon name="users" size={17} /></span><strong>{loadError ? "—" : students.length}</strong><small>{ar ? "الطلاب" : "Students"}</small><span className="student-stat-hint">{ar ? "عرض التفاصيل" : "View details"}</span></button>
              <button type="button" className="student-stat-card student-stat-mint" onClick={() => setBreakdown("teachers")} disabled={loadError}><span className="student-stat-icon"><Icon name="check" size={17} /></span><strong>{loadError ? "—" : teachers.length}</strong><small>{ar ? "المدرسون" : "Instructors"}</small><span className="student-stat-hint">{ar ? "عرض التفاصيل" : "View details"}</span></button>
              <button type="button" className="student-stat-card student-stat-yellow" onClick={() => setBreakdown("courses")} disabled={loadError}><span className="student-stat-icon"><Icon name="book" size={17} /></span><strong>{loadError ? "—" : courses.length}</strong><small>{ar ? "الدورات" : "Courses"}</small><span className="student-stat-hint">{ar ? "عرض التفاصيل" : "View details"}</span></button>
              <button type="button" className="student-stat-card student-stat-pink" onClick={() => setBreakdown("published")} disabled={loadError}><span className="student-stat-icon"><Icon name="shield" size={17} /></span><strong>{loadError ? "—" : publishedCourses.length}</strong><small>{ar ? "منشورة" : "Published"}</small><span className="student-stat-hint">{ar ? "عرض التفاصيل" : "View details"}</span></button>
            </div>
          </div>
        </section>
        <section className="student-badges-section" aria-labelledby="admin-summary-title"><div className="student-badges-heading"><div><span className="student-overline">{ar ? "أرقام فعلية" : "REAL NUMBERS"}</span><h2 id="admin-summary-title">{ar ? "ملخص المنصة" : "Platform summary"}</h2></div></div>
          <ul className="student-achievements-list">
            <li><span className="student-achievement-row"><span className="student-achievement-icon"><Icon name="users" size={18} /></span><span><strong>{ar ? "المستخدمون المسجلون" : "Registered users"}</strong><small>{loadError ? "—" : users.length}</small></span></span></li>
            <li><span className="student-achievement-row"><span className="student-achievement-icon"><Icon name="check" size={18} /></span><span><strong>{ar ? "المدرسون المعينون" : "Assigned teachers"}</strong><small>{loadError ? "—" : teachers.length}</small></span></span></li>
            <li><span className="student-achievement-row"><span className="student-achievement-icon"><Icon name="book" size={18} /></span><span><strong>{ar ? "الدورات المنشورة" : "Published courses"}</strong><small>{loadError ? "—" : publishedCourses.length}</small></span></span></li>
          </ul>
        </section>
        <section className="student-badges-section" aria-labelledby="admin-shortcuts-title"><div className="student-badges-heading"><div><span className="student-overline">{ar ? "روابط سريعة" : "QUICK LINKS"}</span><h2 id="admin-shortcuts-title">{ar ? "إجراءات الإدارة" : "Admin shortcuts"}</h2></div></div>
          <ul className="student-achievements-list">
            <li><Link href="#users" className="student-achievement-row"><span className="student-achievement-icon"><Icon name="users" size={18} /></span><span><strong>{ar ? "إدارة المستخدمين" : "Manage users"}</strong></span><Icon name="arrow" size={15} /></Link></li>
            <li><Link href="#courses" className="student-achievement-row"><span className="student-achievement-icon"><Icon name="book" size={18} /></span><span><strong>{ar ? "إدارة الدورات" : "Manage courses"}</strong></span><Icon name="arrow" size={15} /></Link></li>
            <li><Link href="/admin/control" className="student-achievement-row"><span className="student-achievement-icon"><Icon name="dashboard" size={18} /></span><span><strong>{ar ? "لوحة التحكم الكاملة" : "Complete control hub"}</strong><small>{ar ? "كل أدوات الإدارة في مكان واحد مع بحث" : "Every admin tool in one searchable place"}</small></span><Icon name="arrow" size={15} /></Link></li>
            <li><Link href="/admin/contact-messages" className="student-achievement-row"><span className="student-achievement-icon"><Icon name="message" size={18} /></span><span><strong>{ar ? "رسائل التواصل الواردة" : "Incoming contact messages"}</strong></span><Icon name="arrow" size={15} /></Link></li>
            <li><Link href="/admin/opportunities" className="student-achievement-row"><span className="student-achievement-icon"><Icon name="star" size={18} /></span><span><strong>{ar ? "إدارة الفرص" : "Manage opportunities"}</strong></span><Icon name="arrow" size={15} /></Link></li>
            <li><Link href="/admin/platform" className="student-achievement-row"><span className="student-achievement-icon"><Icon name="shield" size={18} /></span><span><strong>{ar ? "رقابة المنصة" : "Platform oversight"}</strong><small>{ar ? "مستخدمون، أكاديميات، تصنيفات، سجل التدقيق، الوحدات" : "Users, academies, categories, audit log, modules"}</small></span><Icon name="arrow" size={15} /></Link></li>
            <li><Link href="/dashboard" className="student-achievement-row"><span className="student-achievement-icon"><Icon name="dashboard" size={18} /></span><span><strong>{ar ? "لوحة الحساب" : "My dashboard"}</strong></span><Icon name="arrow" size={15} /></Link></li>
          </ul>
        </section>
      </aside>
      {breakdown && <FloatingWindow dir={ar ? "rtl" : "ltr"} title={breakdown === "students" ? (ar ? `الطلاب (${students.length})` : `Students (${students.length})`) : breakdown === "teachers" ? (ar ? `المدرسون (${teachers.length})` : `Instructors (${teachers.length})`) : breakdown === "courses" ? (ar ? `كل الدورات (${courses.length})` : `All courses (${courses.length})`) : (ar ? `الدورات المنشورة (${publishedCourses.length})` : `Published courses (${publishedCourses.length})`)} onClose={() => setBreakdown(null)} closeLabel={ar ? "إغلاق" : "Close"}>
        {breakdown === "students" || breakdown === "teachers" ? (
          (breakdown === "students" ? students : teachers).length === 0 ? (
            <FloatingWindowEmpty>{ar ? "لا توجد حسابات في هذه الفئة بعد." : "No accounts in this group yet."}</FloatingWindowEmpty>
          ) : (
            <FloatingWindowList>{(breakdown === "students" ? students : teachers).map((user) => <FloatingWindowRow key={user.id} title={user.display_name || (ar ? "بلا اسم" : "No name")} meta={<span dir="ltr">{user.email}</span>} />)}</FloatingWindowList>
          )
        ) : (breakdown === "courses" ? courses : publishedCourses).length === 0 ? (
          <FloatingWindowEmpty>{ar ? "لا توجد دورات في هذه الفئة بعد." : "No courses in this group yet."}</FloatingWindowEmpty>
        ) : (
          <FloatingWindowList>{(breakdown === "courses" ? courses : publishedCourses).map((course) => <FloatingWindowRow key={course.id} title={<CourseTitle titleEn={course.title_en} titleAr={course.title_ar} />} meta={localStatus(course.status)} href={course.status === "published" ? `/courses/${course.slug}` : undefined} onNavigate={() => setBreakdown(null)} />)}</FloatingWindowList>
        )}
        <FloatingWindowActions><a className="fw-secondary" href={breakdown === "students" || breakdown === "teachers" ? "#users" : "#courses"} onClick={() => setBreakdown(null)}>{breakdown === "students" || breakdown === "teachers" ? copy.users : copy.courses}</a></FloatingWindowActions>
      </FloatingWindow>}
      {detailCourse && (() => {
        const assignedTeacherNames = assignments.filter((item) => item.course_id === detailCourse.id).map((item) => teachers.find((teacher) => teacher.id === item.teacher_id)).filter((teacher): teacher is typeof teachers[number] => Boolean(teacher));
        return <FloatingWindow dir={ar ? "rtl" : "ltr"} title={<CourseTitle titleEn={detailCourse.title_en} titleAr={detailCourse.title_ar} />} onClose={() => setDetailCourse(null)} closeLabel={ar ? "إغلاق" : "Close"}>
          <p>{detailCourse.description_ar || (ar ? "لم تُضف نبذة لهذه الدورة بعد." : "No Arabic description has been added yet.")}</p>
          <div className="floating-window-facts">
            <span>{ar ? "الحالة" : "Status"}: {localStatus(detailCourse.status)}</span>
            <span>{ar ? "الرابط" : "Slug"}: <span dir="ltr">{detailCourse.slug}</span></span>
            <span>{ar ? "التصنيف" : "Category"}: {detailCourse.category_ar || detailCourse.category_en || "—"}</span>
            <span>{ar ? "المستوى" : "Level"}: {detailCourse.level_ar || detailCourse.level_en || "—"}</span>
          </div>
          <p>{ar ? "المدرسون المسندون" : "Assigned teachers"}: {assignedTeacherNames.length ? assignedTeacherNames.map((teacher) => teacher.display_name || teacher.email).join("، ") : (ar ? "لا يوجد مدرسون مسندون بعد." : "No teachers assigned yet.")}</p>
          <FloatingWindowActions>
            <a className="fw-primary" href={`/dashboard/instructor/courses/${detailCourse.id}`} onClick={() => setDetailCourse(null)}>{copy.builder}</a>
            {detailCourse.status === "published" && <a className="fw-secondary" href={`/courses/${detailCourse.slug}`} onClick={() => setDetailCourse(null)}>{copy.searchCourse}</a>}
          </FloatingWindowActions>
        </FloatingWindow>;
      })()}
      {pendingRole && <ConfirmDialog
        dir={ar ? "rtl" : "ltr"}
        title={copy.confirmRoleTitle}
        description={ar
          ? `سيتغير دور «${pendingRole.user.display_name || pendingRole.user.email}» (${pendingRole.user.email}) من ${pendingRole.currentRole === "teacher" ? copy.teacher : copy.student} إلى ${pendingRole.nextRole === "teacher" ? copy.teacher : copy.student}، وسيُزال الدور الآخر من الحساب.`
          : `The role of “${pendingRole.user.display_name || pendingRole.user.email}” (${pendingRole.user.email}) will change from ${pendingRole.currentRole} to ${pendingRole.nextRole}, and the other role will be removed from the account.`}
        confirmLabel={copy.confirmRole}
        cancelLabel={copy.cancel}
        onCancel={() => setPendingRole(null)}
        onConfirm={() => {
          const userId = pendingRole.user.id;
          setPendingRole(null);
          confirmedRoleRef.current = userId;
          roleFormRefs.current.get(userId)?.requestSubmit();
        }}
      />}
      {pendingDelete && <ConfirmDialog
        dir={ar ? "rtl" : "ltr"}
        title={copy.confirmDeleteTitle}
        description={ar
          ? `سيتم حذف الدورة «${pendingDelete.title_ar}» (${pendingDelete.slug}) نهائيًا مع ملفات موارد دروسها من التخزين، ولا يمكن التراجع عن الحذف.`
          : `Course “${pendingDelete.title_ar}” (${pendingDelete.slug}) will be permanently deleted along with its lesson resource files from storage. This cannot be undone.`}
        confirmLabel={copy.confirmDeleteButton}
        cancelLabel={copy.cancel}
        danger
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          const courseId = pendingDelete.id;
          setPendingDelete(null);
          confirmedDeleteRef.current = courseId;
          deleteFormRefs.current.get(courseId)?.requestSubmit();
        }}
      />}
    </div>
  );
}

function Field({ label, name, defaultValue = "", required = false, pattern, multiline = false }: { label: string; name: string; defaultValue?: string; required?: boolean; pattern?: string; multiline?: boolean }) {
  const id = useId();
  return <div className="form-field"><label htmlFor={id}>{label}</label>{multiline ? <textarea id={id} name={name} defaultValue={defaultValue} maxLength={5000} /> : <input id={id} name={name} defaultValue={defaultValue} required={required} maxLength={name.startsWith("title") ? 160 : name === "slug" ? 160 : 100} pattern={pattern} />}</div>;
}
