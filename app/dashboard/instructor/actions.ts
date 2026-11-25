"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { randomUUID } from "node:crypto";
import { requireCourseManager } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { sanitizeLessonHtml } from "@/lib/sanitize";

function text(formData: FormData, key: string, max = 5000) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}
function uuid(value: string) { return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value); }
function position(value: string) { const parsed = Number(value); return Number.isInteger(parsed) && parsed >= 0 && parsed <= 10000 ? parsed : 0; }
function back(courseId: string, status: string): never { redirect(`/dashboard/instructor/courses/${courseId}?status=${status}`); }

export async function updateInstructorCourseAction(formData: FormData) {
  const user = await requireCourseManager();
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
  if (status === "published") {
    const { data: publishSections } = await supabase.from("course_sections").select("id").eq("course_id", courseId).limit(500);
    const ids = (publishSections ?? []).map((item) => item.id);
    const { data: publishLessons } = ids.length ? await supabase.from("course_lessons").select("id,title_ar,title_en,content_ar,content_en,status").in("section_id", ids).limit(2000) : { data: [] };
    if (!publishLessons?.length || publishLessons.some((lesson) => lesson.status !== "published" || !lesson.title_ar.trim() || !lesson.title_en.trim() || !lesson.content_ar.trim() || !lesson.content_en.trim())) back(courseId, "publish-incomplete");
  }
  const { error } = await supabase.from("courses").update(payload).eq("id", courseId);
  if (error) back(courseId, "error");
  revalidatePath("/dashboard/instructor");
  revalidatePath(`/dashboard/instructor/courses/${courseId}`);
  revalidatePath("/catalog");
  void user;
  back(courseId, "course-saved");
}

export async function createSectionAction(formData: FormData) {
  await requireCourseManager();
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
  await requireCourseManager();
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
  await requireCourseManager();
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

export async function reorderCourseLessonsAction(formData: FormData) {
  await requireCourseManager();
  const courseId = text(formData, "course_id", 80);
  const orderingValue = text(formData, "ordering", 200000);
  if (!uuid(courseId)) back(courseId, "invalid");
  let ordering: Array<{ sectionId: string; lessonIds: string[] }> = [];
  try { ordering = JSON.parse(orderingValue); } catch { back(courseId, "ordering-invalid"); }
  if (!Array.isArray(ordering) || ordering.some((item) => !uuid(item.sectionId) || !Array.isArray(item.lessonIds) || item.lessonIds.some((lessonId) => !uuid(lessonId)))) back(courseId, "ordering-invalid");
  const supabase = await createClient();
  const { data: sections } = await supabase.from("course_sections").select("id").eq("course_id", courseId).limit(500);
  const sectionIds = (sections ?? []).map((item) => item.id);
  if (ordering.length !== sectionIds.length || ordering.some((item) => !sectionIds.includes(item.sectionId))) back(courseId, "ordering-invalid");
  const { data: lessons } = sectionIds.length ? await supabase.from("course_lessons").select("id,section_id").in("section_id", sectionIds).limit(5000) : { data: [] };
  const existingIds = (lessons ?? []).map((item) => item.id).sort();
  const submittedIds = ordering.flatMap((item) => item.lessonIds).sort();
  if (existingIds.length !== submittedIds.length || existingIds.some((id, index) => id !== submittedIds[index]) || new Set(submittedIds).size !== submittedIds.length) back(courseId, "ordering-invalid");
  for (const group of ordering) for (const [index, lessonId] of group.lessonIds.entries()) {
    const { error } = await supabase.from("course_lessons").update({ section_id: group.sectionId, position: index }).eq("id", lessonId);
    if (error) back(courseId, "ordering-save-error");
  }
  revalidatePath(`/dashboard/instructor/courses/${courseId}`);
  back(courseId, "lesson-reordered");
}

export async function uploadLessonResourceAction(formData: FormData) {
  await requireCourseManager();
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

export async function updateLessonContentAction(formData: FormData) {
  await requireCourseManager();
  const courseId = text(formData, "course_id", 80);
  const lessonId = text(formData, "lesson_id", 80);
  const titleAr = text(formData, "title_ar", 160);
  const titleEn = text(formData, "title_en", 160);
  const slug = text(formData, "slug", 120).toLowerCase();
  if (!uuid(courseId) || !uuid(lessonId) || !titleAr || !titleEn || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) back(courseId, "invalid");
  const supabase = await createClient();
  const { data: lesson } = await supabase.from("course_lessons").select("id,section_id").eq("id", lessonId).maybeSingle();
  if (!lesson) back(courseId, "forbidden");
  const { data: section } = await supabase.from("course_sections").select("id,course_id").eq("id", lesson.section_id).eq("course_id", courseId).maybeSingle();
  if (!section) back(courseId, "forbidden");
  const payload = {
    title_ar: titleAr,
    title_en: titleEn,
    slug,
    summary_ar: text(formData, "summary_ar"),
    summary_en: text(formData, "summary_en"),
    content_ar: sanitizeLessonHtml(text(formData, "content_ar", 100000)),
    content_en: sanitizeLessonHtml(text(formData, "content_en", 100000)),
    lesson_type: text(formData, "lesson_type", 20) || "text",
    status: ["draft", "published"].includes(text(formData, "status", 20)) ? text(formData, "status", 20) : "draft",
  };
  const { error } = await supabase.from("course_lessons").update(payload).eq("id", lessonId);
  if (error) back(courseId, "lesson-save-error");
  revalidatePath(`/dashboard/instructor/courses/${courseId}`);
  revalidatePath(`/dashboard/instructor/courses/${courseId}/lessons/${lessonId}`);
  revalidatePath(`/courses/${courseId}`);
  back(courseId, "lesson-updated");
}

export async function deleteLessonResourceAction(formData: FormData) {
  await requireCourseManager();
  const courseId = text(formData, "course_id", 80);
  const resourceId = text(formData, "resource_id", 80);
  if (!uuid(courseId) || !uuid(resourceId)) back(courseId, "invalid");
  const supabase = await createClient();
  const { data: resource } = await supabase.from("lesson_resources").select("id,lesson_id,storage_path").eq("id", resourceId).maybeSingle();
  if (!resource) back(courseId, "resource-not-found");
  const { data: lesson } = await supabase.from("course_lessons").select("id,section_id").eq("id", resource.lesson_id).maybeSingle();
  const { data: section } = lesson ? await supabase.from("course_sections").select("id,course_id").eq("id", lesson.section_id).eq("course_id", courseId).maybeSingle() : { data: null };
  if (!section) back(courseId, "forbidden");
  if (resource.storage_path) {
    const removed = await supabase.storage.from("course-resources").remove([resource.storage_path]);
    if (removed.error && !/not found|no such/i.test(removed.error.message)) back(courseId, "resource-delete-error");
  }
  const { error } = await supabase.from("lesson_resources").delete().eq("id", resourceId);
  if (error) back(courseId, "resource-delete-error");
  revalidatePath(`/dashboard/instructor/courses/${courseId}`);
  back(courseId, "resource-deleted");
}

export async function deleteLessonAction(formData: FormData) {
  await requireCourseManager();
  const courseId = text(formData, "course_id", 80);
  const lessonId = text(formData, "lesson_id", 80);
  if (!uuid(courseId) || !uuid(lessonId)) back(courseId, "invalid");
  const supabase = await createClient();
  const { data: lesson } = await supabase.from("course_lessons").select("id,section_id").eq("id", lessonId).maybeSingle();
  const { data: section } = lesson ? await supabase.from("course_sections").select("id,course_id").eq("id", lesson.section_id).eq("course_id", courseId).maybeSingle() : { data: null };
  if (!section) back(courseId, "forbidden");
  const { data: resources } = await supabase.from("lesson_resources").select("storage_path").eq("lesson_id", lessonId).limit(500);
  const paths = (resources ?? []).flatMap((item) => item.storage_path ? [item.storage_path] : []);
  if (paths.length) {
    const removed = await supabase.storage.from("course-resources").remove(paths);
    if (removed.error && !/not found|no such/i.test(removed.error.message)) back(courseId, "lesson-delete-error");
  }
  const { error } = await supabase.from("course_lessons").delete().eq("id", lessonId);
  if (error) back(courseId, "lesson-delete-error");
  revalidatePath(`/dashboard/instructor/courses/${courseId}`);
  back(courseId, "lesson-deleted");
}

export async function deleteSectionAction(formData: FormData) {
  await requireCourseManager();
  const courseId = text(formData, "course_id", 80);
  const sectionId = text(formData, "section_id", 80);
  if (!uuid(courseId) || !uuid(sectionId)) back(courseId, "invalid");
  const supabase = await createClient();
  const { data: section } = await supabase.from("course_sections").select("id,course_id").eq("id", sectionId).eq("course_id", courseId).maybeSingle();
  if (!section) back(courseId, "forbidden");
  const { data: lessons } = await supabase.from("course_lessons").select("id").eq("section_id", sectionId).limit(500);
  const ids = (lessons ?? []).map((item) => item.id);
  const { data: resources } = ids.length ? await supabase.from("lesson_resources").select("storage_path").in("lesson_id", ids).limit(5000) : { data: [] };
  const paths = (resources ?? []).flatMap((item) => item.storage_path ? [item.storage_path] : []);
  if (paths.length) {
    const removed = await supabase.storage.from("course-resources").remove(paths);
    if (removed.error && !/not found|no such/i.test(removed.error.message)) back(courseId, "section-delete-error");
  }
  const { error } = await supabase.from("course_sections").delete().eq("id", sectionId);
  if (error) back(courseId, "section-delete-error");
  revalidatePath(`/dashboard/instructor/courses/${courseId}`);
  back(courseId, "section-deleted");
}
