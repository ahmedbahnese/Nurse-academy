import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createSeoMetadata } from "@/lib/seo";
import {
  getManagedAcademyIds,
  rowText,
  toManagedAcademy,
  type AcademyCourseSummary,
  type AcademyStaffMember,
  type ManagedAcademyData
} from "@/lib/academy-manager";
import type { StaffPermission } from "@/lib/academy-staff";
import { AcademyManagerDashboard } from "@/components/academy-manager-dashboard";

export const metadata: Metadata = createSeoMetadata({
  title: "إدارة الأكاديمية",
  description: "لوحة مدير الأكاديمية في Nurse Academy: الدورات والتسجيلات والعناصر المعلّقة وإدارة فريق الأكاديمية.",
  path: "/dashboard/academy-manager",
  index: false,
  follow: false
});
export const dynamic = "force-dynamic";

type Row = Record<string, unknown>;

function rowStr(row: Row, key: string): string {
  return typeof row[key] === "string" ? (row[key] as string) : "";
}

/**
 * Loads every managed academy with its courses, enrollment counts, pending
 * items and staff — all from real rows only, no sample data. The `academies`
 * read selects exactly the confirmed live columns; the tables built live
 * outside Git (`academy_memberships`, `course_academies`) are read with
 * `select("*")` + defensive access and only rely on columns confirmed by
 * code grep / Git migrations (see lib/academy-manager.ts).
 */
async function loadManagedAcademies(userId: string, isAdmin: boolean): Promise<{ academies: ManagedAcademyData[]; loadError: boolean }> {
  const supabase = await createClient();
  const { ids, roleByAcademy, error: scopeError } = await getManagedAcademyIds(supabase, userId, isAdmin);
  if (scopeError) return { academies: [], loadError: true };
  if (ids.length === 0) return { academies: [], loadError: false };

  const [{ data: academyRows, error: academyError }, { data: linkRows }] = await Promise.all([
    supabase.from("academies").select("id,slug,name_ar,name_en,description_ar,description_en,status,created_by,created_at,updated_at").in("id", ids).limit(1000),
    supabase.from("course_academies").select("academy_id,course_id").in("academy_id", ids).limit(5000)
  ]);
  if (academyError) return { academies: [], loadError: true };

  const academies = ((academyRows ?? []) as Row[])
    .map((row) => toManagedAcademy(row, roleByAcademy.get(rowStr(row, "id")) ?? "manager"))
    .filter((item): item is NonNullable<typeof item> => item !== null);
  if (academies.length === 0) return { academies: [], loadError: false };

  const academyIds = academies.map((academy) => academy.id);
  const courseIdsByAcademy = new Map<string, string[]>();
  for (const link of (linkRows ?? []) as Row[]) {
    const academyId = rowStr(link, "academy_id");
    const courseId = rowStr(link, "course_id");
    if (!academyId || !courseId) continue;
    const list = courseIdsByAcademy.get(academyId) ?? [];
    if (!list.includes(courseId)) list.push(courseId);
    courseIdsByAcademy.set(academyId, list);
  }
  const allCourseIds = [...new Set([...courseIdsByAcademy.values()].flat())];

  const [{ data: courseRows }, { data: enrollmentRows }, { data: examRows }, { data: assignmentRows }, { data: permissionRows }, { data: membershipRows }] =
    await Promise.all([
      allCourseIds.length
        ? supabase.from("courses").select("id,title_ar,title_en,slug,description_ar,description_en,category_ar,category_en,level_ar,level_en,status").in("id", allCourseIds).order("title_ar", { ascending: true }).limit(1000)
        : Promise.resolve({ data: [] as Row[] }),
      allCourseIds.length
        ? supabase.from("course_enrollments").select("course_id,student_id,status").in("course_id", allCourseIds).in("status", ["active", "completed"]).limit(5000)
        : Promise.resolve({ data: [] as Row[] }),
      allCourseIds.length
        ? supabase.from("exams").select("id,course_id,status").in("course_id", allCourseIds).limit(5000)
        : Promise.resolve({ data: [] as Row[] }),
      allCourseIds.length
        ? supabase.from("assignments").select("id,course_id,status").in("course_id", allCourseIds).limit(5000)
        : Promise.resolve({ data: [] as Row[] }),
      supabase.from("academy_staff_permissions").select("academy_id,user_id,permission").in("academy_id", academyIds).limit(5000),
      supabase.from("academy_memberships").select("*").in("academy_id", academyIds).limit(5000)
    ]);

  const coursesById = new Map<string, Row>();
  for (const row of (courseRows ?? []) as Row[]) {
    const id = rowStr(row, "id");
    if (id) coursesById.set(id, row);
  }

  const activeByCourse = new Map<string, number>();
  const completedByCourse = new Map<string, number>();
  const studentsByCourse = new Map<string, Set<string>>();
  for (const row of (enrollmentRows ?? []) as Row[]) {
    const courseId = rowStr(row, "course_id");
    const studentId = rowStr(row, "student_id");
    if (!courseId) continue;
    if (rowStr(row, "status") === "completed") completedByCourse.set(courseId, (completedByCourse.get(courseId) ?? 0) + 1);
    else activeByCourse.set(courseId, (activeByCourse.get(courseId) ?? 0) + 1);
    if (studentId) {
      const set = studentsByCourse.get(courseId) ?? new Set<string>();
      set.add(studentId);
      studentsByCourse.set(courseId, set);
    }
  }

  const draftExamsByCourse = new Map<string, number>();
  for (const row of (examRows ?? []) as Row[]) {
    if (rowStr(row, "status") === "draft") {
      const courseId = rowStr(row, "course_id");
      draftExamsByCourse.set(courseId, (draftExamsByCourse.get(courseId) ?? 0) + 1);
    }
  }

  const assignmentIdsByCourse = new Map<string, string[]>();
  for (const row of (assignmentRows ?? []) as Row[]) {
    const courseId = rowStr(row, "course_id");
    const assignmentId = rowStr(row, "id");
    if (!courseId || !assignmentId) continue;
    const list = assignmentIdsByCourse.get(courseId) ?? [];
    list.push(assignmentId);
    assignmentIdsByCourse.set(courseId, list);
  }
  const allAssignmentIds = [...new Set([...assignmentIdsByCourse.values()].flat())];
  const ungradedByAssignment = new Map<string, number>();
  if (allAssignmentIds.length) {
    const { data: submissionRows } = await supabase
      .from("assignment_submissions")
      .select("assignment_id,status")
      .in("assignment_id", allAssignmentIds)
      .eq("status", "submitted")
      .limit(5000);
    for (const row of (submissionRows ?? []) as Row[]) {
      const assignmentId = rowStr(row, "assignment_id");
      ungradedByAssignment.set(assignmentId, (ungradedByAssignment.get(assignmentId) ?? 0) + 1);
    }
  }

  // Staff = union of permission holders and membership rows. Names/emails
  // come from `profiles` on a best-effort basis: Git RLS there is
  // self-or-admin, so a non-admin manager may only resolve their own row —
  // unresolved staff are shown by short id, never with an invented name.
  const staffUserIds = new Set<string>();
  const permissionsByAcademyUser = new Map<string, StaffPermission[]>();
  for (const row of (permissionRows ?? []) as Row[]) {
    const academyId = rowStr(row, "academy_id");
    const userId = rowStr(row, "user_id");
    const permission = rowStr(row, "permission");
    if (!academyId || !userId || !permission) continue;
    staffUserIds.add(userId);
    const key = `${academyId}:${userId}`;
    const list = permissionsByAcademyUser.get(key) ?? [];
    if (!list.includes(permission as StaffPermission)) list.push(permission as StaffPermission);
    permissionsByAcademyUser.set(key, list);
  }
  const membershipRoleByAcademyUser = new Map<string, string>();
  for (const row of (membershipRows ?? []) as Row[]) {
    const academyId = rowStr(row, "academy_id");
    const userId = rowStr(row, "user_id");
    const role = rowStr(row, "role");
    if (!academyId || !userId) continue;
    staffUserIds.add(userId);
    membershipRoleByAcademyUser.set(`${academyId}:${userId}`, role);
  }
  const profileById = new Map<string, { displayName: string; email: string }>();
  if (staffUserIds.size) {
    const { data: profileRows } = await supabase
      .from("profiles")
      .select("id,email,display_name")
      .in("id", [...staffUserIds])
      .limit(1000);
    for (const row of (profileRows ?? []) as Row[]) {
      const id = rowStr(row, "id");
      if (id) profileById.set(id, { displayName: rowText(row as Row, "display_name"), email: rowText(row as Row, "email") });
    }
  }

  const result: ManagedAcademyData[] = academies.map((academy) => {
    const courseIds = courseIdsByAcademy.get(academy.id) ?? [];
    const courses: AcademyCourseSummary[] = courseIds.flatMap((courseId) => {
      const row = coursesById.get(courseId);
      if (!row) return [];
      const ungraded = (assignmentIdsByCourse.get(courseId) ?? []).reduce(
        (sum, assignmentId) => sum + (ungradedByAssignment.get(assignmentId) ?? 0),
        0
      );
      return [{
        id: courseId,
        titleAr: rowText(row, "title_ar"),
        titleEn: rowText(row, "title_en"),
        slug: rowText(row, "slug"),
        categoryAr: rowText(row, "category_ar"),
        categoryEn: rowText(row, "category_en"),
        levelAr: rowText(row, "level_ar"),
        levelEn: rowText(row, "level_en"),
        status: rowText(row, "status"),
        activeEnrollments: activeByCourse.get(courseId) ?? 0,
        completedEnrollments: completedByCourse.get(courseId) ?? 0,
        draftExams: draftExamsByCourse.get(courseId) ?? 0,
        ungradedSubmissions: ungraded
      }];
    });
    const students = new Set<string>();
    for (const courseId of courseIds) {
      for (const studentId of studentsByCourse.get(courseId) ?? []) students.add(studentId);
    }
    const pending = {
      draftCourses: courses.filter((course) => course.status === "draft").length,
      draftExams: courses.reduce((sum, course) => sum + course.draftExams, 0),
      ungradedSubmissions: courses.reduce((sum, course) => sum + course.ungradedSubmissions, 0)
    };
    const staffByUser = new Map<string, AcademyStaffMember>();
    for (const key of [...permissionsByAcademyUser.keys(), ...membershipRoleByAcademyUser.keys()]) {
      const [academyId, userId] = key.split(":");
      if (academyId !== academy.id || !userId) continue;
      const profile = profileById.get(userId);
      staffByUser.set(userId, {
        userId,
        displayName: profile?.displayName || null,
        email: profile?.email || null,
        membershipRole: membershipRoleByAcademyUser.get(key) ?? null,
        permissions: permissionsByAcademyUser.get(key) ?? []
      });
    }
    const staff = [...staffByUser.values()].sort((a, b) =>
      (a.displayName ?? a.email ?? a.userId).localeCompare(b.displayName ?? b.email ?? b.userId)
    );
    return { academy, courses, pending, staff, totalStudents: students.size };
  });

  return { academies: result, loadError: false };
}

export default async function AcademyManagerDashboardPage() {
  const user = await requireUser();
  const isAdmin = user.roles.includes("admin");
  const { academies, loadError } = await loadManagedAcademies(user.id, isAdmin);
  const isEnglish = user.preferredLanguage === "en";

  return (
    <main className="section section-tight" dir={isEnglish ? "ltr" : "rtl"}>
      <div className="container">
        <header className="section-head">
          <div>
            <span className="section-kicker">ACADEMY MANAGER</span>
            <h1 className="section-title">{isEnglish ? "Academy management" : "إدارة الأكاديمية"}</h1>
            <p className="section-copy">
              {isEnglish
                ? "Academies you manage: their courses, enrollments, pending items and staff — from real records only."
                : "الأكاديميات التي تديرها: دوراتها وتسجيلاتها وعناصرها المعلّقة وفريقها — من السجلات الفعلية فقط."}
            </p>
          </div>
          <Link className="button button-secondary button-small" href="/dashboard">
            {isEnglish ? "Back to workspace" : "العودة إلى مساحة العمل"}
          </Link>
        </header>
        <AcademyManagerDashboard academies={academies} loadError={loadError} isEnglish={isEnglish} />
      </div>
    </main>
  );
}
