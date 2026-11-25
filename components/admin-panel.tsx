"use client";

import Link from "next/link";
import { useEffect, useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AccountAvatar } from "@/components/account-avatar";
import { useLanguage } from "@/components/language-provider";
import { DashboardActions, DashboardScrollButtons } from "@/components/dashboard-controls";
import { updatePreferredLanguageAction } from "@/app/account/settings/actions";
import { createCourseAction, deleteCourseAction, saveCourseTeachersAction, updateCourseAction, updateUserRoleAction } from "@/app/admin/actions";
import type { AdminUser, ManagedCourse } from "@/lib/supabase/types";

type Assignment = { course_id: string; teacher_id: string };

export function AdminPanel({ users, courses, assignments, status = "", loadError = false, currentAdmin }: { users: AdminUser[]; courses: ManagedCourse[]; assignments: Assignment[]; status?: string; loadError?: boolean; currentAdmin: { id: string; email: string; displayName: string; preferredLanguage: "ar" | "en" } }) {
  const { locale, setLocale } = useLanguage();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [languagePending, startLanguageTransition] = useTransition();
  useEffect(() => setLocale(currentAdmin.preferredLanguage), [currentAdmin.preferredLanguage, setLocale]);
  const ar = locale === "ar";
  const copy = ar
    ? { title: "إدارة Nurse Academy", users: "المستخدمون", courses: "الدورات", add: "إضافة دورة", nameAr: "العنوان بالعربية", nameEn: "العنوان بالإنجليزية", slug: "الرابط المختصر (slug)", descAr: "الوصف بالعربية", descEn: "الوصف بالإنجليزية", catAr: "التصنيف بالعربية", catEn: "التصنيف بالإنجليزية", levelAr: "المستوى العربي", levelEn: "المستوى الإنجليزي", status: "الحالة", save: "حفظ التغييرات", create: "إنشاء الدورة", assign: "المدرسون المسندون", saveAssign: "حفظ الإسناد", role: "الدور", student: "طالب", teacher: "مدرس", admin: "مدير — محمي", email: "البريد الإلكتروني", displayName: "الاسم", updated: "تم الحفظ.", deleted: "حُذفت الدورة.", roleSaved: "تم تحديث الدور.", assignSaved: "تم تحديث الإسناد.", publishIncomplete: "لا يمكن نشر الدورة قبل اكتمال جميع الدروس ونشرها بالمحتوى العربي والإنجليزي.", invalid: "البيانات غير مكتملة أو غير صالحة.", error: "تعذر تنفيذ العملية. تحقق من البيانات أو أعد المحاولة.", emptyUsers: "لا يوجد مستخدمون مسجلون حتى الآن.", emptyCourses: "لا توجد دورات في قاعدة البيانات.", confirmDelete: "هل تريد حذف هذه الدورة؟ لا يمكن استعادة حذفها.", searchCourse: "عرض التفاصيل", builder: "إدارة الأقسام والدروس" }
    : { title: "Manage Nurse Academy", users: "Users", courses: "Courses", add: "Add a course", nameAr: "Arabic title", nameEn: "English title", slug: "URL slug", descAr: "Arabic description", descEn: "English description", catAr: "Arabic category", catEn: "English category", levelAr: "Arabic level", levelEn: "English level", status: "Status", save: "Save changes", create: "Create course", assign: "Assigned teachers", saveAssign: "Save assignments", role: "Role", student: "Student", teacher: "Teacher", admin: "Admin — protected", email: "Email", displayName: "Name", updated: "Saved.", deleted: "Course deleted.", roleSaved: "Role updated.", assignSaved: "Assignments updated.", publishIncomplete: "The course cannot be published until every lesson is published with Arabic and English content.", invalid: "Some required data is missing or invalid.", error: "The operation failed. Check the data and try again.", emptyUsers: "No users have registered yet.", emptyCourses: "There are no courses in the database yet.", confirmDelete: "Delete this course? This cannot be undone.", searchCourse: "View details", builder: "Manage sections and lessons" };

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
    <div className="container admin-console" dir="ltr">
      <aside className="admin-sidebar" dir={ar ? "rtl" : "ltr"} aria-label={ar ? "التنقل الإداري" : "Administration navigation"}>
        <Link href="/" className="learning-brand"><span className="learning-brand-mark" aria-hidden="true">N</span><span><strong>Nurse Academy</strong><small>LEARN · CARE · EXCEL</small></span></Link>
        <p className="learning-nav-label">{ar ? "إدارة المنصة" : "PLATFORM ADMIN"}</p>
        <nav className="learning-nav">
          <a href="#overview"><span aria-hidden="true">▦</span>{ar ? "نظرة عامة" : "Overview"}</a>
          <a href="#users"><span aria-hidden="true">♙</span>{ar ? "المستخدمون" : "Users"}</a>
          <a href="#courses"><span aria-hidden="true">▤</span>{ar ? "الدورات" : "Courses"}</a>
        </nav>
        <div className="admin-sidebar-support-links"><Link href="/dashboard/support">{ar ? "الدعم" : "Support"}</Link><Link href="/nurse-ai">{ar ? "الدعم الذكي" : "AI Support"}</Link></div>
        <div className="admin-sidebar-bottom"><Link className="button button-secondary button-small" href="/account/settings">{ar ? "إعدادات الحساب" : "Account settings"}</Link><Link className="button button-secondary button-small" href="/dashboard">{ar ? "العودة إلى حسابي" : "Back to account"}</Link></div>
      </aside>
      <div className="admin-console-main" dir={ar ? "rtl" : "ltr"}>
      <header className="student-topbar admin-topbar">
        <div className="student-greeting"><span>{ar ? "مساحة إدارة المنصة" : "PLATFORM ADMINISTRATION"}</span><strong>{ar ? `مرحبًا، ${safeName}` : `Hello, ${safeName}`}</strong></div>
        <label className="student-search admin-search"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.5 4.5" /></svg><span className="sr-only">{ar ? "ابحث في المستخدمين والدورات" : "Search users and courses"}</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={ar ? "بحث في المستخدمين والدورات…" : "Search users and courses…"} /></label>
        <DashboardActions userId={currentAdmin.id} name={safeName} locale={ar ? "ar" : "en"} languagePending={languagePending} onToggleLanguageAction={toggleLanguageAction} />
      </header>
      <div className="admin-heading" id="overview"><div><p className="section-kicker">{ar ? "إدارة المنصة" : "PLATFORM ADMINISTRATION"}</p><h1 className="page-title">{copy.title}</h1><p className="page-description">{ar ? "إدارة المستخدمين والدورات الحالية." : "Manage current users and courses."}</p></div></div>
      <section className="admin-role-preview" aria-labelledby="admin-role-preview-title"><div><p className="section-kicker">{ar ? "عرض فقط — دون تغيير الهوية أو الصلاحيات" : "VIEW ONLY — IDENTITY AND PERMISSIONS UNCHANGED"}</p><h2 id="admin-role-preview-title">{ar ? "معاينة واجهات الأدوار" : "Preview role interfaces"}</h2><p>{ar ? "معاينة شكلية لا تنتحل مستخدمًا ولا تحمّل بيانات أو تنفذ إجراءات بصلاحية المدير." : "Visual-only previews do not impersonate users, load role data, or run actions with administrator privileges."}</p></div><div className="admin-role-preview-links"><Link href="/admin/preview/student">{ar ? "الطالب" : "Student"}</Link><Link href="/admin/preview/academy-manager">{ar ? "مدير الأكاديمية" : "Academy manager"}</Link><Link href="/admin/preview/academy-instructor">{ar ? "مدرس أكاديمية" : "Academy instructor"}</Link><Link href="/admin/preview/independent-instructor">{ar ? "مدرس مستقل" : "Independent instructor"}</Link></div></section>
      <div className="admin-stat-grid" aria-label={ar ? "ملخص أعداد قاعدة البيانات" : "Database count summary"}>
        <article className="admin-stat-card"><span aria-hidden="true">♙</span><div><small>{ar ? "الطلاب" : "Students"}</small><strong>{loadError ? "—" : students.length}</strong></div></article>
        <article className="admin-stat-card"><span aria-hidden="true">♧</span><div><small>{ar ? "المدرسون" : "Instructors"}</small><strong>{loadError ? "—" : teachers.length}</strong></div></article>
        <article className="admin-stat-card"><span aria-hidden="true">▤</span><div><small>{ar ? "إجمالي الدورات" : "Total courses"}</small><strong>{loadError ? "—" : courses.length}</strong></div></article>
        <article className="admin-stat-card"><span aria-hidden="true">✓</span><div><small>{ar ? "الدورات المنشورة" : "Published courses"}</small><strong>{loadError ? "—" : publishedCourses.length}</strong></div></article>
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
              <div className="admin-user-role">{isAdmin ? <span className="status-pill status-admin">{copy.admin}</span> : <form action={updateUserRoleAction} className="inline-admin-form"><input type="hidden" name="user_id" value={user.id} /><label className="sr-only" htmlFor={`role-${user.id}`}>{copy.role}</label><select id={`role-${user.id}`} name="role" defaultValue={currentRole}><option value="student">{copy.student}</option><option value="teacher">{copy.teacher}</option></select><button className="button button-secondary button-small" type="submit">{ar ? "حفظ الدور" : "Save role"}</button></form>}</div>
            </article>;
          })}
        </div> : <div className="empty-state">{users.length ? (ar ? "لا توجد حسابات تطابق البحث." : "No accounts match this search.") : copy.emptyUsers}</div>}
      </section>

      <section className="admin-section" id="courses" aria-labelledby="courses-title">
        <div className="admin-section-heading"><div><p className="section-kicker">02</p><h2 id="courses-title">{copy.courses} <span className="count-pill">{loadError ? "—" : courses.length}</span></h2></div></div>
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
                <div className="admin-course-card-heading"><h3>{course.title_ar}</h3><span className={`status-pill status-${course.status}`}>{localStatus(course.status)}</span></div>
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
                <div className="admin-form-actions"><button className="button button-primary" type="submit">{copy.save}</button><Link className="text-link" href={`/dashboard/instructor/courses/${course.id}`}>{copy.builder}</Link>{course.status === "published" && <Link className="text-link" href={`/courses/${course.slug}`}>{copy.searchCourse}</Link>}</div>
              </form>
              <form action={saveCourseTeachersAction} className="teacher-assignment-form detail-card">
                <input type="hidden" name="course_id" value={course.id} />
                <div className="form-field"><label htmlFor={`teachers-${course.id}`}>{copy.assign}</label><select id={`teachers-${course.id}`} name="teacher_ids" multiple size={Math.min(4, Math.max(2, teachers.length))} defaultValue={selectedTeacherIds}>{teachers.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.display_name || teacher.email}</option>)}</select><small>{ar ? "يُسند المدرسون إلى هذه الدورة فقط بعد منحهم دور مدرس." : "Only users with the teacher role can be assigned."}</small></div>
                <button className="button button-secondary button-small" type="submit">{copy.saveAssign}</button>
              </form>
              <form action={deleteCourseAction} className="admin-delete-form" onSubmit={(event) => { if (!window.confirm(copy.confirmDelete)) event.preventDefault(); }}><input type="hidden" name="course_id" value={course.id} /><button className="button button-danger button-small" type="submit">{ar ? "حذف الدورة" : "Delete course"}</button></form>
            </article>;
          })}
        </div> : <div className="empty-state">{courses.length ? (ar ? "لا توجد دورات تطابق البحث." : "No courses match this search.") : copy.emptyCourses}</div>}
      </section>
      </div>
      <aside className="admin-profile-column" dir={ar ? "rtl" : "ltr"} aria-label={ar ? "الملف الشخصي للمسؤول" : "Administrator profile"}>
        <section className="admin-profile-card"><AccountAvatar userId={currentAdmin.id} name={currentAdmin.displayName || currentAdmin.email} className="admin-profile-avatar" /><span className="admin-role-chip">{ar ? "مسؤول موثق" : "Verified administrator"}</span><h2>{currentAdmin.displayName || (ar ? "المسؤول" : "Administrator")}</h2><p dir="ltr">{currentAdmin.email}</p><Link href="/account/settings" className="button button-secondary button-small">{ar ? "إعدادات الحساب" : "Account settings"}</Link></section>
        <section className="admin-profile-card admin-empty-side-card"><h3>{ar ? "الإنجازات" : "Achievements"}</h3><p>{ar ? "لا توجد سجلات إنجازات فعلية مرتبطة بحساب المسؤول." : "No persisted achievements are associated with this administrator account."}</p></section>
        <section className="admin-profile-card admin-empty-side-card"><h3>{ar ? "العروض" : "Offers"}</h3><p>{ar ? "لا توجد عروض منشورة في هذه اللوحة حاليًا." : "No offers are published in this dashboard yet."}</p><Link href="/opportunities">{ar ? "استعرض الفرص المنشورة" : "Browse published opportunities"}</Link></section>
        <section className="admin-profile-card"><h3>{ar ? "ملخص المنصة" : "Platform summary"}</h3><dl><div><dt>{ar ? "المستخدمون المسجلون" : "Registered users"}</dt><dd>{loadError ? "—" : users.length}</dd></div><div><dt>{ar ? "المدرسون المعينون" : "Assigned teachers"}</dt><dd>{loadError ? "—" : teachers.length}</dd></div><div><dt>{ar ? "الدورات المنشورة" : "Published courses"}</dt><dd>{loadError ? "—" : publishedCourses.length}</dd></div></dl></section>
        <section className="admin-profile-card admin-profile-shortcuts"><h3>{ar ? "إجراءات الإدارة" : "Admin shortcuts"}</h3><Link href="#users">{ar ? "إدارة المستخدمين" : "Manage users"}</Link><Link href="#courses">{ar ? "إدارة الدورات" : "Manage courses"}</Link><Link href="/dashboard">{ar ? "لوحة الحساب" : "My dashboard"}</Link></section>
      </aside>
      <DashboardScrollButtons locale={ar ? "ar" : "en"} />
    </div>
  );
}

function Field({ label, name, defaultValue = "", required = false, pattern, multiline = false }: { label: string; name: string; defaultValue?: string; required?: boolean; pattern?: string; multiline?: boolean }) {
  const id = useId();
  return <div className="form-field"><label htmlFor={id}>{label}</label>{multiline ? <textarea id={id} name={name} defaultValue={defaultValue} maxLength={5000} /> : <input id={id} name={name} defaultValue={defaultValue} required={required} maxLength={name.startsWith("title") ? 160 : name === "slug" ? 160 : 100} pattern={pattern} />}</div>;
}
