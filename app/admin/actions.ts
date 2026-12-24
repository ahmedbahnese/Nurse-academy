"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { autoFillBilingual } from "@/lib/translate";
import { parseTopicList, resolveUniqueSlug, slugifyTitle } from "@/lib/quick-course";
import type { CourseStatus } from "@/lib/supabase/types";

function value(formData: FormData, key: string) {
  const item = formData.get(key);
  return typeof item === "string" ? item.trim() : "";
}

function validUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function validStatus(value: string): value is CourseStatus {
  return value === "draft" || value === "published" || value === "archived";
}

function courseFields(formData: FormData) {
  const fields = {
    title_ar: value(formData, "title_ar").slice(0, 160),
    title_en: value(formData, "title_en").slice(0, 160),
    slug: value(formData, "slug").toLowerCase(),
    description_ar: value(formData, "description_ar").slice(0, 5000),
    description_en: value(formData, "description_en").slice(0, 5000),
    category_ar: value(formData, "category_ar").slice(0, 100),
    category_en: value(formData, "category_en").slice(0, 100),
    level_ar: value(formData, "level_ar").slice(0, 80),
    level_en: value(formData, "level_en").slice(0, 80),
    status: value(formData, "status")
  };
  if (!fields.title_ar || !fields.title_en || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(fields.slug) || !validStatus(fields.status)) return null;
  return { ...fields, status: fields.status as CourseStatus };
}

async function courseHasCompletePublishedLessons(supabase: Awaited<ReturnType<typeof createClient>>, courseId: string) {
  const { data: sections, error: sectionsError } = await supabase.from("course_sections").select("id").eq("course_id", courseId).limit(500);
  if (sectionsError) return false;
  const sectionIds = (sections ?? []).map((section) => section.id);
  if (!sectionIds.length) return false;
  const { data: lessons, error: lessonsError } = await supabase.from("course_lessons").select("title_ar,title_en,content_ar,content_en,status").in("section_id", sectionIds).limit(5000);
  if (lessonsError || !lessons?.length) return false;
  return lessons.every((lesson) => lesson.status === "published" && lesson.title_ar.trim() && lesson.title_en.trim() && lesson.content_ar.trim() && lesson.content_en.trim());
}

export async function createCourseAction(formData: FormData) {
  const admin = await requireRole("admin");
  const fields = courseFields(formData);
  if (!fields) redirect("/admin?status=invalid-course");
  const supabase = await createClient();
  if (fields.status === "published") redirect("/admin?status=publish-incomplete");
  const { error } = await supabase.from("courses").insert({ ...fields, created_by: admin.id });
  if (error) redirect("/admin?status=course-error");
  revalidatePath("/admin");
  revalidatePath("/catalog");
  redirect("/admin?status=course-saved");
}

export async function updateCourseAction(formData: FormData) {
  await requireRole("admin");
  const id = value(formData, "course_id");
  const fields = courseFields(formData);
  if (!validUuid(id) || !fields) redirect("/admin?status=invalid-course");
  const supabase = await createClient();
  if (fields.status === "published" && !(await courseHasCompletePublishedLessons(supabase, id))) redirect("/admin?status=publish-incomplete");
  const { error } = await supabase.from("courses").update(fields).eq("id", id);
  if (error) redirect("/admin?status=course-error");
  revalidatePath("/admin");
  revalidatePath("/catalog");
  revalidatePath(`/courses/${fields.slug}`);
  redirect("/admin?status=course-saved");
}

export async function deleteCourseAction(formData: FormData) {
  await requireRole("admin");
  const id = value(formData, "course_id");
  if (!validUuid(id)) redirect("/admin?status=invalid-course");
  const supabase = await createClient();
  const { data: sections } = await supabase.from("course_sections").select("id").eq("course_id", id).limit(500);
  const sectionIds = (sections ?? []).map((section) => section.id);
  const { data: lessons } = sectionIds.length ? await supabase.from("course_lessons").select("id").in("section_id", sectionIds).limit(5000) : { data: [] as { id: string }[] };
  const lessonIds = (lessons ?? []).map((lesson) => lesson.id);
  const { data: resources } = lessonIds.length ? await supabase.from("lesson_resources").select("storage_path").in("lesson_id", lessonIds).limit(5000) : { data: [] as { storage_path: string | null }[] };
  const storagePaths = (resources ?? []).flatMap((resource) => resource.storage_path ? [resource.storage_path] : []);
  if (storagePaths.length) {
    const { error: storageError } = await supabase.storage.from("course-resources").remove(storagePaths);
    if (storageError) redirect("/admin?status=course-error");
  }
  const { error } = await supabase.from("courses").delete().eq("id", id);
  if (error) redirect("/admin?status=course-error");
  revalidatePath("/admin");
  revalidatePath("/catalog");
  redirect("/admin?status=course-deleted");
}

const QUICK_LESSON_PLACEHOLDER_AR = "محتوى الدرس لم يُكتب بعد — أضف فيديو تعليميًا أو نصًا أو قائمة تحقق من محرر الدرس.";
const QUICK_LESSON_PLACEHOLDER_EN = "Lesson content not written yet — add an instructional video, text, or a checklist from the lesson editor.";

/**
 * Quick course creator (admin only): paste a topic list, one topic per
 * line, and the course is built automatically — one section + one lesson
 * per topic, positions 0..N in paste order, slugs generated
 * (lesson-1..N, unique within the course; the lesson page resolves a
 * slug inside its course). No hand-typed slugs, no manual numbering.
 *
 * Lessons start as drafts with an honest placeholder content note, so
 * nothing looks finished before it is: the creator adds video/content
 * in the Course Builder and publishes each lesson before the course
 * itself can be published (the existing publish gate enforces this).
 */
export async function createCourseQuickAction(formData: FormData) {
  const admin = await requireRole("admin");
  const quickPage = "/admin/quick-course";
  const titleAr = value(formData, "title_ar").slice(0, 160);
  const { topics, errors } = parseTopicList(value(formData, "topics"));
  if (!titleAr || topics.length === 0 || errors.length) redirect(`${quickPage}?status=${errors.length ? "topics-invalid" : "invalid"}`);
  const [title, description, category, level] = await Promise.all([
    autoFillBilingual(titleAr, value(formData, "title_en").slice(0, 160)),
    autoFillBilingual(value(formData, "description_ar").slice(0, 5000), value(formData, "description_en").slice(0, 5000)),
    autoFillBilingual(value(formData, "category_ar").slice(0, 100) || "التمريض", value(formData, "category_en").slice(0, 100) || "Nursing"),
    autoFillBilingual(value(formData, "level_ar").slice(0, 80), value(formData, "level_en").slice(0, 80)),
  ]);
  const translationFailed = title.failed || description.failed || category.failed || level.failed;
  const supabase = await createClient();
  const { data: existingSlugs } = await supabase.from("courses").select("slug").limit(5000);
  const taken = new Set((existingSlugs ?? []).map((row) => row.slug as string));
  const base = slugifyTitle(title.en) || slugifyTitle(title.ar) || `course-${Date.now().toString(36)}`;
  const slug = resolveUniqueSlug(base, taken);
  const { data: course, error: courseError } = await supabase.from("courses").insert({
    title_ar: title.ar,
    title_en: title.en,
    slug,
    description_ar: description.ar,
    description_en: description.en,
    category_ar: category.ar,
    category_en: category.en,
    level_ar: level.ar,
    level_en: level.en,
    status: "draft",
    created_by: admin.id,
  }).select("id").single();
  if (courseError || !course) redirect(`${quickPage}?status=course-error`);
  let partial = false;
  for (const [index, topic] of topics.entries()) {
    const { data: section, error: sectionError } = await supabase.from("course_sections").insert({
      course_id: course.id,
      position: index,
      title_ar: topic.title_ar,
      title_en: "",
    }).select("id").single();
    if (sectionError || !section) { partial = true; break; }
    const { error: lessonError } = await supabase.from("course_lessons").insert({
      section_id: section.id,
      position: 0,
      slug: `lesson-${index + 1}`,
      title_ar: topic.title_ar,
      title_en: "",
      summary_ar: topic.title_ar,
      summary_en: "",
      content_ar: QUICK_LESSON_PLACEHOLDER_AR,
      content_en: QUICK_LESSON_PLACEHOLDER_EN,
      lesson_type: "text",
      status: "draft",
      duration_minutes: topic.duration_minutes,
      video_url: null,
      video_allow_external: false,
      checklist: [],
    });
    if (lessonError) { partial = true; break; }
  }
  revalidatePath("/admin");
  revalidatePath("/catalog");
  if (partial) redirect(`/dashboard/instructor/courses/${course.id}?status=course-quick-partial`);
  redirect(`/dashboard/instructor/courses/${course.id}?status=${translationFailed ? "course-quick-created-no-translation" : "course-quick-created"}`);
}

export async function updateUserRoleAction(formData: FormData) {
  const admin = await requireRole("admin");
  const userId = value(formData, "user_id");
  const role = value(formData, "role");
  if (!validUuid(userId) || userId === admin.id || (role !== "student" && role !== "teacher")) {
    redirect("/admin?status=role-error");
  }

  const supabase = await createClient();
  const [{ data: targetRoles }, { data: target }] = await Promise.all([
    supabase.from("user_roles").select("role").eq("user_id", userId),
    supabase.from("profiles").select("id").eq("id", userId).maybeSingle()
  ]);
  if (!target || (targetRoles ?? []).some((row) => row.role === "admin")) redirect("/admin?status=role-error");

  const { error: addError } = await supabase.from("user_roles").upsert({ user_id: userId, role, assigned_by: admin.id }, { onConflict: "user_id,role" });
  if (addError) redirect("/admin?status=role-error");
  const otherRole = role === "teacher" ? "student" : "teacher";
  const { error: removeError } = await supabase.from("user_roles").delete().eq("user_id", userId).eq("role", otherRole);
  if (removeError) redirect("/admin?status=role-error");
  revalidatePath("/admin");
  revalidatePath("/dashboard");
  redirect("/admin?status=role-saved");
}

export async function saveCourseTeachersAction(formData: FormData) {
  const admin = await requireRole("admin");
  const courseId = value(formData, "course_id");
  const teacherIds = [...new Set(formData.getAll("teacher_ids").filter((item): item is string => typeof item === "string" && validUuid(item)))];
  if (!validUuid(courseId) || teacherIds.length > 100) redirect("/admin?status=assignment-error");

  const supabase = await createClient();
  if (teacherIds.length) {
    const { data: approved } = await supabase.from("user_roles").select("user_id").eq("role", "teacher").in("user_id", teacherIds);
    if ((approved ?? []).length !== teacherIds.length) redirect("/admin?status=assignment-error");
    const { error } = await supabase.from("course_teachers").upsert(
      teacherIds.map((teacher_id) => ({ course_id: courseId, teacher_id, assigned_by: admin.id })),
      { onConflict: "course_id,teacher_id" }
    );
    if (error) redirect("/admin?status=assignment-error");
  }

  const { data: existing } = await supabase.from("course_teachers").select("teacher_id").eq("course_id", courseId);
  const removedIds = (existing ?? []).map((row) => row.teacher_id).filter((id) => !teacherIds.includes(id));
  if (removedIds.length) {
    const { error } = await supabase.from("course_teachers").delete().eq("course_id", courseId).in("teacher_id", removedIds);
    if (error) redirect("/admin?status=assignment-error");
  }

  revalidatePath("/admin");
  revalidatePath("/dashboard");
  redirect("/admin?status=assignment-saved");
}

// Known platform module keys (must match the seed in
// 20261130050000_platform_modules.sql). Only these keys can be toggled;
// anything else is rejected so a crafted form value cannot create
// arbitrary config rows. This is config only: no module page reads
// platform_modules yet, so toggling does not hide a module from the UI
// today — enforcement is a separate follow-up.
const PLATFORM_MODULE_KEYS = ["courses", "exams", "assignments", "certificates", "opportunities", "cms", "media", "messages", "notifications", "nurse_ai"] as const;

export async function togglePlatformModuleAction(formData: FormData) {
  await requireRole("admin");
  const key = value(formData, "module_key");
  const enabledRaw = value(formData, "enabled");
  if (!(PLATFORM_MODULE_KEYS as readonly string[]).includes(key) || (enabledRaw !== "true" && enabledRaw !== "false")) {
    redirect("/admin/platform?status=module-error");
  }
  const supabase = await createClient();
  const { error } = await supabase
    .from("platform_modules")
    .upsert({ key, enabled: enabledRaw === "true", updated_at: new Date().toISOString() }, { onConflict: "key" });
  if (error) redirect("/admin/platform?status=module-error");
  revalidateTag("platform-modules");
  revalidatePath("/admin/platform");
  redirect("/admin/platform?status=module-saved");
}
