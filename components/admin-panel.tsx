"use client";

import Link from "next/link";
import { useId } from "react";
import { AccountAvatar } from "@/components/account-avatar";
import { useLanguage } from "@/components/language-provider";
import { createCourseAction, deleteCourseAction, saveCourseTeachersAction, updateCourseAction, updateUserRoleAction } from "@/app/admin/actions";
import type { AdminUser, ManagedCourse } from "@/lib/supabase/types";

type Assignment = { course_id: string; teacher_id: string };

export function AdminPanel({ users, courses, assignments, status = "", currentAdmin }: { users: AdminUser[]; courses: ManagedCourse[]; assignments: Assignment[]; status?: string; currentAdmin: { id: string; email: string; displayName: string } }) {
  const { locale } = useLanguage();
  const ar = locale === "ar";
  const copy = ar
    ? { title: "إدارة Nurse Academy", users: "المستخدمون", courses: "الدورات", add: "إضافة دورة", nameAr: "العنوان بالعربية", nameEn: "العنوان بالإنجليزية", slug: "الرابط المختصر (slug)", descAr: "الوصف بالعربية", descEn: "الوصف بالإنجليزية", catAr: "التصنيف بالعربية", catEn: "التصنيف بالإنجليزية", levelAr: "المستوى بالعربية", levelEn: "المستوى بالإنجليزية", status: "الحالة", save: "حفظ التغييرات", create: "إنشاء الدورة", assign: "المدرسون المسندون", saveAssign: "حفظ الإسناد", role: "الدور", student: "طالب", teacher: "مدرس", admin: "مدير — محمي", email: "البريد الإلكتروني", displayName: "الاسم", updated: "تم الحفظ.", deleted: "حُذفت الدورة.", roleSaved: "تم تحديث الدور.", assignSaved: "تم تحديث الإسناد.", invalid: "البيانات غير مكتملة أو غير صالحة.", error: "تعذر تنفيذ العملية. تحقق من البيانات أو أعد المحاولة.", emptyUsers: "لا يوجد مستخدمون مسجلون حتى الآن.", emptyCourses: "لا توجد دورات في قاعدة البيانات.", confirmDelete: "هل تريد حذف هذه الدورة؟ لا يمكن استعادة حذفها.", searchCourse: "عرض التفاصيل" }
    : { title: "Manage Nurse Academy", users: "Users", courses: "Courses", add: "Add a course", nameAr: "Arabic title", nameEn: "English title", slug: "URL slug", descAr: "Arabic description", descEn: "English description", catAr: "Arabic category", catEn: "English category", levelAr: "Arabic level", levelEn: "English level", status: "Status", save: "Save changes", create: "Create course", assign: "Assigned teachers", saveAssign: "Save assignments", role: "Role", student: "Student", teacher: "Teacher", admin: "Admin — protected", email: "Email", displayName: "Name", updated: "Saved.", deleted: "Course deleted.", roleSaved: "Role updated.", assignSaved: "Assignments updated.", invalid: "Some required data is missing or invalid.", error: "The operation failed. Check the data and try again.", emptyUsers: "No users have registered yet.", emptyCourses: "There are no courses in the database yet.", confirmDelete: "Delete this course? This cannot be undone.", searchCourse: "View details" };

  const notice = status === "course-saved" ? copy.updated : status === "course-deleted" ? copy.deleted : status === "role-saved" ? copy.roleSaved : status === "assignment-saved" ? copy.assignSaved : status ? (status.startsWith("invalid") ? copy.invalid : copy.error) : "";
  const teachers = users.filter((user) => user.roles.includes("teacher") && !user.roles.includes("admin"));
  const students = users.filter((user) => user.roles.includes("student"));
  const publishedCourses = courses.filter((course) => course.status === "published");
  const statuses = ["draft", "published", "archived"] as const;
  const localStatus = (value: string) => ar ? ({ draft: "مسودة", published: "منشورة", archived: "مؤرشفة" }[value] ?? value) : value;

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
        <div className="admin-sidebar-bottom"><Link className="button button-secondary button-small" href="/account/settings">{ar ? "إعدادات الحساب" : "Account settings"}</Link><Link className="button button-secondary button-small" href="/dashboard">{ar ? "العودة إلى حسابي" : "Back to account"}</Link></div>
      </aside>
      <div className="admin-console-main" dir={ar ? "rtl" : "ltr"}>
      <div className="admin-heading" id="overview"><div><p className="section-kicker">{ar ? "إدارة المنصة" : "PLATFORM ADMINISTRATION"}</p><h1 className="page-title">{copy.title}</h1><p className="page-description">{ar ? "إدارة المستخدمين والدورات الحالية." : "Manage current users and courses."}</p></div></div>
      <section className="admin-role-preview" aria-labelledby="admin-role-preview-title"><div><p className="section-kicker">{ar ? "عرض فقط — دون تغيير الهوية أو الصلاحيات" : "VIEW ONLY — IDENTITY AND PERMISSIONS UNCHANGED"}</p><h2 id="admin-role-preview-title">{ar ? "معاينة واجهات الأدوار" : "Preview role interfaces"}</h2><p>{ar ? "معاينة شكلية لا تنتحل مستخدمًا ولا تحمّل بيانات أو تنفذ إجراءات بصلاحية المدير." : "Visual-only previews do not impersonate users, load role data, or run actions with administrator privileges."}</p></div><div className="admin-role-preview-links"><Link href="/admin/preview/student">{ar ? "الطالب" : "Student"}</Link><Link href="/admin/preview/academy-manager">{ar ? "مدير الأكاديمية" : "Academy manager"}</Link><Link href="/admin/preview/academy-instructor">{ar ? "مدرس أكاديمية" : "Academy instructor"}</Link><Link href="/admin/preview/independent-instructor">{ar ? "مدرس مستقل" : "Independent instructor"}</Link></div></section>
      <div className="admin-stat-grid" aria-label={ar ? "ملخص أعداد قاعدة البيانات" : "Database count summary"}>
        <article className="admin-stat-card"><span aria-hidden="true">♙</span><div><small>{ar ? "الطلاب" : "Students"}</small><strong>{students.length}</strong></div></article>
        <article className="admin-stat-card"><span aria-hidden="true">♧</span><div><small>{ar ? "المدرسون" : "Instructors"}</small><strong>{teachers.length}</strong></div></article>
        <article className="admin-stat-card"><span aria-hidden="true">▤</span><div><small>{ar ? "إجمالي الدورات" : "Total courses"}</small><strong>{courses.length}</strong></div></article>
        <article className="admin-stat-card"><span aria-hidden="true">✓</span><div><small>{ar ? "الدورات المنشورة" : "Published courses"}</small><strong>{publishedCourses.length}</strong></div></article>
      </div>
      {notice && <p className="form-message" role="status">{notice}</p>}

      <section className="admin-section" id="users" aria-labelledby="users-title">
        <div className="admin-section-heading"><div><p className="section-kicker">01</p><h2 id="users-title">{copy.users} <span className="count-pill">{users.length}</span></h2></div></div>
        {users.length ? <div className="admin-list">
          {users.map((user) => {
            const isAdmin = user.roles.includes("admin");
            const currentRole = user.roles.includes("teacher") ? "teacher" : "student";
            return <article className="admin-user-card" key={user.id}>
              <div className="admin-user-info"><strong>{user.display_name || (ar ? "بلا اسم" : "No name")}</strong><span dir="ltr">{user.email}</span></div>
              <div className="admin-user-role">{isAdmin ? <span className="status-pill status-admin">{copy.admin}</span> : <form action={updateUserRoleAction} className="inline-admin-form"><input type="hidden" name="user_id" value={user.id} /><label className="sr-only" htmlFor={`role-${user.id}`}>{copy.role}</label><select id={`role-${user.id}`} name="role" defaultValue={currentRole}><option value="student">{copy.student}</option><option value="teacher">{copy.teacher}</option></select><button className="button button-secondary button-small" type="submit">{ar ? "حفظ الدور" : "Save role"}</button></form>}</div>
            </article>;
          })}
        </div> : <div className="empty-state">{copy.emptyUsers}</div>}
      </section>

      <section className="admin-section" id="courses" aria-labelledby="courses-title">
        <div className="admin-section-heading"><div><p className="section-kicker">02</p><h2 id="courses-title">{copy.courses} <span className="count-pill">{courses.length}</span></h2></div></div>
        <form action={createCourseAction} className="admin-course-form detail-card">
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
        </form>

        {courses.length ? <div className="admin-course-list">
          {courses.map((course) => {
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
                <div className="admin-form-actions"><button className="button button-primary" type="submit">{copy.save}</button>{course.status === "published" && <Link className="text-link" href={`/courses/${course.slug}`}>{copy.searchCourse}</Link>}</div>
              </form>
              <form action={saveCourseTeachersAction} className="teacher-assignment-form detail-card">
                <input type="hidden" name="course_id" value={course.id} />
                <div className="form-field"><label htmlFor={`teachers-${course.id}`}>{copy.assign}</label><select id={`teachers-${course.id}`} name="teacher_ids" multiple size={Math.min(4, Math.max(2, teachers.length))} defaultValue={selectedTeacherIds}>{teachers.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.display_name || teacher.email}</option>)}</select><small>{ar ? "يُسند المدرسون إلى هذه الدورة فقط بعد منحهم دور مدرس." : "Only users with the teacher role can be assigned."}</small></div>
                <button className="button button-secondary button-small" type="submit">{copy.saveAssign}</button>
              </form>
              <form action={deleteCourseAction} className="admin-delete-form" onSubmit={(event) => { if (!window.confirm(copy.confirmDelete)) event.preventDefault(); }}><input type="hidden" name="course_id" value={course.id} /><button className="button button-danger button-small" type="submit">{ar ? "حذف الدورة" : "Delete course"}</button></form>
            </article>;
          })}
        </div> : <div className="empty-state">{copy.emptyCourses}</div>}
      </section>
      </div>
      <aside className="admin-profile-column" dir={ar ? "rtl" : "ltr"} aria-label={ar ? "الملف الشخصي للمسؤول" : "Administrator profile"}>
        <section className="admin-profile-card"><AccountAvatar userId={currentAdmin.id} name={currentAdmin.displayName || currentAdmin.email} className="admin-profile-avatar" /><span className="admin-role-chip">{ar ? "مسؤول موثق" : "Verified administrator"}</span><h2>{currentAdmin.displayName || (ar ? "المسؤول" : "Administrator")}</h2><p dir="ltr">{currentAdmin.email}</p><Link href="/account/settings" className="button button-secondary button-small">{ar ? "إعدادات الحساب" : "Account settings"}</Link></section>
        <section className="admin-profile-card"><h3>{ar ? "ملخص المنصة" : "Platform summary"}</h3><dl><div><dt>{ar ? "المستخدمون المسجلون" : "Registered users"}</dt><dd>{users.length}</dd></div><div><dt>{ar ? "المدرسون المعينون" : "Assigned teachers"}</dt><dd>{teachers.length}</dd></div><div><dt>{ar ? "الدورات المنشورة" : "Published courses"}</dt><dd>{publishedCourses.length}</dd></div></dl></section>
        <section className="admin-profile-card admin-profile-shortcuts"><h3>{ar ? "إجراءات الإدارة" : "Admin shortcuts"}</h3><Link href="#users">{ar ? "إدارة المستخدمين" : "Manage users"}</Link><Link href="#courses">{ar ? "إدارة الدورات" : "Manage courses"}</Link><Link href="/dashboard">{ar ? "لوحة الحساب" : "My dashboard"}</Link></section>
      </aside>
    </div>
  );
}

function Field({ label, name, defaultValue = "", required = false, pattern, multiline = false }: { label: string; name: string; defaultValue?: string; required?: boolean; pattern?: string; multiline?: boolean }) {
  const id = useId();
  return <div className="form-field"><label htmlFor={id}>{label}</label>{multiline ? <textarea id={id} name={name} defaultValue={defaultValue} maxLength={5000} /> : <input id={id} name={name} defaultValue={defaultValue} required={required} maxLength={name.startsWith("title") ? 160 : name === "slug" ? 160 : 100} pattern={pattern} />}</div>;
}
