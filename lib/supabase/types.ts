export type AppRole = "student" | "teacher" | "admin";
export type CourseStatus = "draft" | "published" | "archived";

export type ManagedCourse = {
  id: string;
  title_ar: string;
  title_en: string;
  slug: string;
  description_ar: string;
  description_en: string;
  category_ar: string;
  category_en: string;
  level_ar: string;
  level_en: string;
  status: CourseStatus;
  created_at: string;
  updated_at: string;
};

export type ProfileSummary = {
  id: string;
  email: string;
  display_name: string;
  preferred_language: "ar" | "en";
  created_at: string;
};

export type AdminUser = ProfileSummary & { roles: AppRole[] };
