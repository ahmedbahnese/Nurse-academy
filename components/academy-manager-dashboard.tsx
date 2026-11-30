"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  FloatingWindow,
  FloatingWindowActions,
  FloatingWindowEmpty,
  FloatingWindowList,
  FloatingWindowRow
} from "@/components/floating-window";
import { AcademyStaffManager } from "@/components/academy-staff-manager";
import type { AcademyCourseSummary, ManagedAcademyData } from "@/lib/academy-manager";
import styles from "./academy-manager-dashboard.module.css";

type Props = {
  academies: ManagedAcademyData[];
  loadError: boolean;
  isEnglish: boolean;
};

type StatWindow = "academies" | "courses" | "students" | "pending" | null;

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
 * Academy manager dashboard (client). All rows come from the server page —
 * nothing new is fetched here. Titles open draggable FloatingWindow detail
 * views (same pattern as the student/instructor dashboards); the staff
 * section per academy is `AcademyStaffManager`.
 */
export function AcademyManagerDashboard({ academies, loadError, isEnglish }: Props) {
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

  if (loadError) {
    return (
      <div className="empty-state" role="alert">
        <h2>{isEnglish ? "Academy data could not be loaded" : "تعذرت قراءة بيانات الأكاديمية"}</h2>
        <p>
          {isEnglish
            ? "Please try again later. No academies have been hidden and no sample data is shown."
            : "يرجى المحاولة لاحقًا. لم تُخفَ أي أكاديمية ولم تُعرض بيانات تجريبية."}
        </p>
      </div>
    );
  }

  if (academies.length === 0) {
    return (
      <div className="empty-state">
        <h2>{isEnglish ? "You do not manage any academy yet" : "لا تدير أي أكاديمية بعد"}</h2>
        <p>
          {isEnglish
            ? "Academies where you hold an owner or manager membership will appear here. If you manage an academy and it does not appear, the membership read permission may not be enabled yet — ask a platform admin to check it."
            : "ستظهر هنا الأكاديميات التي تحمل فيها عضوية مالك أو مدير. إذا كنت تدير أكاديمية ولا تظهر هنا، فقد تكون صلاحية قراءة العضويات غير مفعّلة بعد — اطلب من مسؤول المنصة مراجعتها."}
        </p>
        <p dir="ltr">No managed academies found for this account.</p>
        <Link className="button button-secondary button-small" href="/academies">
          {isEnglish ? "Browse academies" : "تصفح الأكاديميات"}
        </Link>
      </div>
    );
  }

  const statCards: { id: Exclude<StatWindow, null>; label: string; value: number }[] = [
    { id: "academies", label: isEnglish ? "Managed academies" : "الأكاديميات المدارة", value: totals.academies },
    { id: "courses", label: isEnglish ? "Courses" : "الدورات", value: totals.courses },
    { id: "students", label: isEnglish ? "Enrolled students" : "الطلاب المسجلون", value: totals.students },
    { id: "pending", label: isEnglish ? "Pending items" : "العناصر المعلّقة", value: totals.pending }
  ];

  return (
    <>
      <section className={styles.stats} aria-label={isEnglish ? "Academy summary" : "ملخص الأكاديميات"}>
        {statCards.map((card) => (
          <button key={card.id} type="button" className={styles.statCard} onClick={() => setStatWindow(card.id)} aria-label={`${card.label}: ${card.value} — ${isEnglish ? "view details" : "عرض التفاصيل"}`}>
            <span>{card.label}</span>
            <strong>{card.value}</strong>
            <small>{isEnglish ? "View details →" : "عرض التفاصيل ←"}</small>
          </button>
        ))}
      </section>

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
              <div className={styles.courseGrid}>
                {item.courses.map((course) => (
                  <article className="detail-card" key={course.id}>
                    <div className={styles.courseTop}>
                      <span className={styles.statusPill}>{statusLabel(course.status, isEnglish)}</span>
                      <span aria-hidden="true">✦</span>
                    </div>
                    <h4>
                      <button type="button" className="instructor-course-title-button" onClick={() => setDetailCourse({ academy: item, course })} aria-label={`${courseTitle(course, isEnglish)} — ${isEnglish ? "view details" : "عرض التفاصيل"}`}>
                        {courseTitle(course, isEnglish)}
                      </button>
                    </h4>
                    <p>{isEnglish ? (course.categoryEn || course.categoryAr || "Nursing education") : (course.categoryAr || course.categoryEn || "تعليم التمريض")}{course.levelAr ? ` · ${isEnglish ? course.levelEn || course.levelAr : course.levelAr}` : ""}</p>
                    <p className={styles.courseFacts}>
                      {isEnglish
                        ? `${course.activeEnrollments + course.completedEnrollments} enrolled · ${course.ungradedSubmissions} ungraded · ${course.draftExams} draft exams`
                        : `${course.activeEnrollments + course.completedEnrollments} مسجل · ${course.ungradedSubmissions} بلا تصحيح · ${course.draftExams} امتحان مسودة`}
                    </p>
                    {course.status === "published" && course.slug && (
                      <Link className="button button-secondary button-small" href={`/courses/${course.slug}`}>
                        {isEnglish ? "View course" : "عرض الدورة"}
                      </Link>
                    )}
                  </article>
                ))}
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
              {isEnglish ? "Open course builder" : "فتح منشئ الدورة"}
            </Link>
          </FloatingWindowActions>
        </FloatingWindow>
      )}
    </>
  );
}
