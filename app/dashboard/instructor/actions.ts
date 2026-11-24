"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { randomUUID } from "node:crypto";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

function text(formData: FormData, key: string, max = 5000) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}
function uuid(value: string) { return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value); }
function position(value: string) { const parsed = Number(value); return Number.isInteger(parsed) && parsed >= 0 && parsed <= 10000 ? parsed : 0; }
function back(courseId: string, status: string): never { redirect(`/dashboard/instructor/courses/${courseId}?status=${status}`); }

export async function updateInstructorCourseAction(formData: FormData) {
  const user = await requireRole("teacher");
  const courseId = text(formData, "course_id", 80);
  const status = text(formData, "status", 20);
  if (!uuid(courseId) || !["draft", "published", "archived"].includes(status)) back(courseId, "invalid");
  const payload = {
    title_ar: text(formData, "title_ar", 160), title_en: text(formData, "title_en", 160),
    description_ar: text(formData, "description_ar"), description_en: text(formData, "description_en"),
    category_ar: text(formData, "category_ar", 100), category_en: text(formData, "category_en", 100),
    level_ar: text(formData, "level_ar", 80), level_en: text(formData, "level_en", 80), status
  };
  if (!payload.title_ar || !payload.title_en) back(courseId, "invalid");
  const supabase = await createClient();
  const { error } = await supabase.from("courses").update(payload).eq("id", courseId);
  if (error) back(courseId, "error");
  revalidatePath("/dashboard/instructor");
  revalidatePath(`/dashboard/instructor/courses/${courseId}`);
  revalidatePath("/catalog");
  void user;
  back(courseId, "course-saved");
}

export async function createSectionAction(formData: FormData) {
  await requireRole("teacher");
  const courseId = text(formData, "course_id", 80);
  if (!uuid(courseId)) back(courseId, "invalid");
  const supabase = await createClient();
  const { data: last } = await supabase.from("course_sections").select("position").eq("course_id", courseId).order("position", { ascending: false }).limit(1).maybeSingle();
  const { error } = await supabase.from("course_sections").insert({ course_id: courseId, position: (last?.position ?? -1) + 1, title_ar: text(formData, "title_ar", 160), title_en: text(formData, "title_en", 160) });
  if (error) back(courseId, "section-error");
  revalidatePath(`/dashboard/instructor/courses/${courseId}`);
  back(courseId, "section-saved");
}

export async function createLessonAction(formData: FormData) {
  await requireRole("teacher");
  const courseId = text(formData, "course_id", 80);
  const sectionId = text(formData, "section_id", 80);
  const slug = text(formData, "slug", 120).toLowerCase();
  if (!uuid(courseId) || !uuid(sectionId) || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) back(courseId, "invalid");
  const supabase = await createClient();
  const { data: section } = await supabase.from("course_sections").select("id,course_id").eq("id", sectionId).eq("course_id", courseId).maybeSingle();
  if (!section) back(courseId, "forbidden");
  const { data: last } = await supabase.from("course_lessons").select("position").eq("section_id", sectionId).order("position", { ascending: false }).limit(1).maybeSingle();
  const { error } = await supabase.from("course_lessons").insert({ section_id: sectionId, position: (last?.position ?? -1) + 1, slug, title_ar: text(formData, "title_ar", 160), title_en: text(formData, "title_en", 160), summary_ar: text(formData, "summary_ar"), summary_en: text(formData, "summary_en"), content_ar: text(formData, "content_ar"), content_en: text(formData, "content_en"), lesson_type: text(formData, "lesson_type", 20) || "text", status: "draft" });
  if (error) back(courseId, "lesson-error");
  revalidatePath(`/dashboard/instructor/courses/${courseId}`);
  back(courseId, "lesson-saved");
}

export async function updateLessonPositionAction(formData: FormData) {
  await requireRole("teacher");
  const courseId = text(formData, "course_id", 80);
  const lessonId = text(formData, "lesson_id", 80);
  const nextPosition = position(text(formData, "position", 20));
  if (!uuid(courseId) || !uuid(lessonId)) back(courseId, "invalid");
  const supabase = await createClient();
  const { data: sections } = await supabase.from("course_sections").select("id").eq("course_id", courseId).limit(500);
  const sectionIds = (sections ?? []).map((item) => item.id);
  const { error } = await supabase.from("course_lessons").update({ position: nextPosition }).eq("id", lessonId).in("section_id", sectionIds);
  if (error) back(courseId, "lesson-error");
  revalidatePath(`/dashboard/instructor/courses/${courseId}`);
  back(courseId, "lesson-reordered");
}

export async function uploadLessonResourceAction(formData: FormData) {
  await requireRole("teacher");
  const courseId = text(formData, "course_id", 80);
  const lessonId = text(formData, "lesson_id", 80);
  const file = formData.get("file");
  if (!uuid(courseId) || !uuid(lessonId) || !(file instanceof File) || file.size === 0 || file.size > 50 * 1024 * 1024) back(courseId, "file-invalid");
  const allowed = new Set(["application/pdf", "image/jpeg", "image/png", "image/webp", "audio/mpeg", "audio/wav", "video/mp4", "video/webm"]);
  if (!allowed.has(file.type)) back(courseId, "file-type-invalid");
  const supabase = await createClient();
  const { data: lesson } = await supabase.from("course_lessons").select("id,section_id").eq("id", lessonId).maybeSingle();
  if (!lesson) back(courseId, "forbidden");
  const { data: section } = await supabase.from("course_sections").select("id,course_id").eq("id", lesson.section_id).eq("course_id", courseId).maybeSingle();
  if (!section) back(courseId, "forbidden");
  const safeName = file.name.toLowerCase().replace(/[^a-z0-9._-]+/g, "-").slice(-120) || "resource";
  const storagePath = `course/${courseId}/${lessonId}-${randomUUID()}-${safeName}`;
  const upload = await supabase.storage.from("course-resources").upload(storagePath, file, { contentType: file.type, upsert: false });
  if (upload.error) back(courseId, "file-upload-error");
  const resourceType = file.type.startsWith("video/") ? "video" : "file";
  const result = await supabase.from("lesson_resources").insert({ lesson_id: lessonId, title_ar: file.name.slice(0, 160), title_en: file.name.slice(0, 160), resource_type: resourceType, storage_path: storagePath, is_public: false, position: 0 });
  if (result.error) {
    await supabase.storage.from("course-resources").remove([storagePath]);
    back(courseId, "resource-save-error");
  }
  revalidatePath(`/dashboard/instructor/courses/${courseId}`);
  revalidatePath(`/courses/${courseId}`);
  back(courseId, "resource-saved");
}
