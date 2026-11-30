/**
 * Academy staff constants — client-safe (no server imports).
 *
 * The permission enum comes from migration
 * `20261124101500_platform_modules_and_rls.sql`:
 *   academy_staff_permission =
 *     'content_manager' | 'student_support' | 'data_entry' | 'academy_moderator'
 * and the `academy_staff_permissions` table is
 *   (academy_id, user_id, permission, assigned_by, created_at)
 *   with PK (academy_id, user_id, permission).
 * Server helpers live in `@/lib/academy-manager`; this file holds only the
 * values client components need so they never import server-only code.
 */
export const STAFF_PERMISSIONS = [
  "content_manager",
  "student_support",
  "data_entry",
  "academy_moderator"
] as const;

export type StaffPermission = (typeof STAFF_PERMISSIONS)[number];

export function isStaffPermission(value: string): value is StaffPermission {
  return (STAFF_PERMISSIONS as readonly string[]).includes(value);
}

export const STAFF_PERMISSION_LABELS: Record<StaffPermission, { ar: string; en: string }> = {
  content_manager: { ar: "مدير محتوى", en: "Content manager" },
  student_support: { ar: "دعم الطلاب", en: "Student support" },
  data_entry: { ar: "إدخال بيانات", en: "Data entry" },
  academy_moderator: { ar: "مشرف أكاديمية", en: "Academy moderator" }
};

export const STAFF_PERMISSION_DESCRIPTIONS: Record<StaffPermission, { ar: string; en: string }> = {
  // Mirrors what `private.can_manage_course` actually grants: only
  // content_manager can manage course content; the other three are
  // academy-scoped support roles with no course-management grant in SQL.
  content_manager: {
    ar: "إدارة محتوى دورات الأكاديمية (الدروس والامتحانات والواجبات).",
    en: "Manage the academy's course content (lessons, exams, assignments)."
  },
  student_support: {
    ar: "متابعة الطلاب والرد على استفساراتهم داخل الأكاديمية.",
    en: "Follow up with students and answer their questions inside the academy."
  },
  data_entry: {
    ar: "إدخال بيانات الأكاديمية وتحديث سجلاتها.",
    en: "Enter academy data and keep its records up to date."
  },
  academy_moderator: {
    ar: "الإشراف على أنشطة الأكاديمية ومراجعة المحتوى.",
    en: "Moderate academy activity and review content."
  }
};
