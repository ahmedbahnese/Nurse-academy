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

export type CmsPageStatus = "draft" | "published" | "archived";

export type CmsPage = {
  id: string;
  slug: string;
  title_ar: string;
  title_en: string;
  body_ar: string;
  body_en: string;
  status: CmsPageStatus;
  published_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type MediaAsset = {
  id: string;
  owner_id: string | null;
  academy_id: string | null;
  course_id: string | null;
  storage_path: string;
  file_name: string;
  mime_type: string;
  byte_size: number;
  is_private: boolean;
  created_at: string;
};
