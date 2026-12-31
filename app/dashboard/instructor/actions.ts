"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireCourseManager } from "@/lib/auth";
import { notifyMany } from "@/lib/notifications";
import { createClient } from "@/lib/supabase/server";
import { sanitizeLessonHtml } from "@/lib/sanitize";
import { autoFillBilingual, autoFillBilingualHtml } from "@/lib/translate";
import { parseVideoUrl } from "@/lib/video";
import { parseChecklist } from "@/lib/checklist";
import { parseTopicList, resolveUniqueSlug, slugifyTitle } from "@/lib/quick-course";

function text(formData: FormData, key: string, max = 5000) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}
function uuid(value: string) { return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value); }
function position(value: string) { const parsed = Number(value); return Number.isInteger(parsed) && parsed >= 0 && parsed <= 10000 ? parsed : 0; }
function back(courseId: string, status: string): never { redirect(`/dashboard/instructor/courses/${courseId}?status=${status}`); }

const TEACHER_LESSON_PLACEHOLDER_AR = "محتوى الدرس لم يُكتب بعد — أضف فيديو تعليميًا أو نصًا أو قائمة تحقق من محرر الدرس.";
const TEACHER_LESSON_PLACEHOLDER_EN = "Lesson content not written yet — add an instructional video, text, or a checklist from the lesson editor.";

/**
 * Teacher course creation (Batch 33, Ahmed: «المدرس يقدر ينشي دورة»).
 * A teacher (or admin) creates their OWN course, always as a draft with
 * created_by = themselves; teacher may publish own course (enforced here,
 * in updateInstructorCourseAction, and by the DB trigger in
 * stage/sitting-2026-12-31-teacher-courses.sql). Optional pasted topic
 * list builds section+lesson drafts exactly like the admin quick
 * creator. Self-assignment in course_teachers is attempted so the
 * course shows in the assigned list and admin assignment UI; ownership
 * access itself comes from created_by via private.can_manage_course.
 *
 * Until the sitting SQL is applied live, the courses INSERT is rejected
 * by RLS (42501) and this fails gracefully with
 * ?status=course-create-unavailable — no partial row, honest message.
 */
export async function createTeacherCourseAction(formData: FormData) {
  const user = await requireCourseManager();
  const newPage = "/dashboard/instructor/new-course";
  const titleAr = text(formData, "title_ar", 160);
  const topicsRaw = text(formData, "topics", 20000);
  const { topics, errors } = topicsRaw ? parseTopicList(topicsRaw) : { topics: [], errors: [] as string[] };
  if (!titleAr || errors.length) redirect(`${newPage}?status=${errors.length ? "topics-invalid" : "invalid"}`);
  const [title, description, category, level] = await Promise.all([
    autoFillBilingual(titleAr, text(formData, "title_en", 160)),
    autoFillBilingual(text(formData, "description_ar"), text(formData, "description_en")),
    autoFillBilingual(text(formData, "category_ar", 100) || "التمريض", text(formData, "category_en", 100) || "Nursing"),
    autoFillBilingual(text(formData, "level_ar", 80), text(formData, "level_en", 80)),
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
    created_by: user.id,
  }).select("id").single();
  if (courseError || !course) {
    // 42501 = RLS rejection: the teacher-insert policy is not live yet.
    redirect(`${newPage}?status=${courseError?.code === "42501" ? "course-create-unavailable" : "course-error"}`);
  }
  // Best-effort self-assignment (admin assignment UI + assigned list).
  // Ownership access does not depend on it (created_by), so a failure
  // here never blocks the created draft.
  await supabase.from("course_teachers").insert({ course_id: course.id, teacher_id: user.id, assigned_by: user.id });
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
      content_ar: TEACHER_LESSON_PLACEHOLDER_AR,
      content_en: TEACHER_LESSON_PLACEHOLDER_EN,
      lesson_type: "text",
      status: "draft",
      duration_minutes: topic.duration_minutes,
      video_url: null,
      video_allow_external: false,
      checklist: [],
    });
    if (lessonError) { partial = true; break; }
  }
  revalidatePath("/dashboard/instructor");
  revalidatePath("/admin");
  if (partial) redirect(`/dashboard/instructor/courses/${course.id}?status=course-quick-partial`);
  redirect(`/dashboard/instructor/courses/${course.id}?status=${translationFailed ? "course-teacher-created-no-translation" : "course-teacher-created"}`);
}

export async function updateInstructorCourseAction(formData: FormData) {
  const user = await requireCourseManager();
  const courseId = text(formData, "course_id", 80);
  const status = text(formData, "status", 20);
  if (!uuid(courseId) || !["draft", "published", "archived"].includes(status)) back(courseId, "invalid");
  // Write once: any bilingual pair with one side empty is auto-translated
  // (free providers, server-side). A failed translation never blocks the
  // save — the pair stays half-empty and the notice says so honestly.
  const [title, description, category, level] = await Promise.all([
    autoFillBilingual(text(formData, "title_ar", 160), text(formData, "title_en", 160)),
    autoFillBilingual(text(formData, "description_ar"), text(formData, "description_en")),
    autoFillBilingual(text(formData, "category_ar", 100), text(formData, "category_en", 100)),
    autoFillBilingual(text(formData, "level_ar", 80), text(formData, "level_en", 80)),
  ]);
  const translationFailed = title.failed || description.failed || category.failed || level.failed;
  const payload = {
    title_ar: title.ar, title_en: title.en,
    description_ar: description.ar, description_en: description.en,
    category_ar: category.ar, category_en: category.en,
    level_ar: level.ar, level_en: level.en, status
  };
  if (!payload.title_ar && !payload.title_en) back(courseId, "invalid");
  const supabase = await createClient();
  // Batch 33 (Ahmed amendment): a teacher may publish/unpublish ONLY
  // their own created course; admin unchanged. Assigned teachers who
  // did not create the course cannot change its status. Publish
  // completeness gate below still applies. DB trigger enforces same.
  if (!user.roles.includes("admin")) {
    const { data: current } = await supabase.from("courses").select("status,created_by").eq("id", courseId).maybeSingle();
    if (current && current.status !== status && current.created_by !== user.id) back(courseId, "publish-admin-only");
  }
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
  back(courseId, translationFailed ? "course-saved-no-translation" : "course-saved");
}

export async function createSectionAction(formData: FormData) {
  await requireCourseManager();
  const courseId = text(formData, "course_id", 80);
  if (!uuid(courseId)) back(courseId, "invalid");
  const supabase = await createClient();
  const title = await autoFillBilingual(text(formData, "title_ar", 160), text(formData, "title_en", 160));
  if (!title.ar && !title.en) back(courseId, "invalid");
  const { data: last } = await supabase.from("course_sections").select("position").eq("course_id", courseId).order("position", { ascending: false }).limit(1).maybeSingle();
  const { error } = await supabase.from("course_sections").insert({ course_id: courseId, position: (last?.position ?? -1) + 1, title_ar: title.ar, title_en: title.en });
  if (error) back(courseId, "section-error");
  revalidatePath(`/dashboard/instructor/courses/${courseId}`);
  back(courseId, title.failed ? "section-saved-no-translation" : "section-saved");
}

export async function createLessonAction(formData: FormData) {
  await requireCourseManager();
  const courseId = text(formData, "course_id", 80);
  const sectionId = text(formData, "section_id", 80);
  const slug = text(formData, "slug", 120).toLowerCase();
  if (!uuid(courseId) || !uuid(sectionId) || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) back(courseId, "invalid");
  // Video: only a playable link (YouTube / Vimeo / direct mp4|webm) is
  // accepted — the lesson page embeds it on-site. Anything else is an
  // invalid save, not a silent broken player.
  const videoUrlRaw = text(formData, "video_url", 2000);
  const videoUrl = videoUrlRaw ? parseVideoUrl(videoUrlRaw) : null;
  if (videoUrlRaw && (!videoUrl || videoUrl.kind === "invalid")) back(courseId, "invalid");
  const checklist = parseChecklist(text(formData, "checklist", 200000));
  const [title, summary, content] = await Promise.all([
    autoFillBilingual(text(formData, "title_ar", 160), text(formData, "title_en", 160)),
    autoFillBilingual(text(formData, "summary_ar"), text(formData, "summary_en")),
    autoFillBilingualHtml(sanitizeLessonHtml(text(formData, "content_ar", 100000)), sanitizeLessonHtml(text(formData, "content_en", 100000))),
  ]);
  const translationFailed = title.failed || summary.failed || content.failed;
  if (!title.ar && !title.en) back(courseId, "invalid");
  const supabase = await createClient();
  const { data: section } = await supabase.from("course_sections").select("id,course_id").eq("id", sectionId).eq("course_id", courseId).maybeSingle();
  if (!section) back(courseId, "forbidden");
  const { data: last } = await supabase.from("course_lessons").select("position").eq("section_id", sectionId).order("position", { ascending: false }).limit(1).maybeSingle();
  const { error } = await supabase.from("course_lessons").insert({ section_id: sectionId, position: (last?.position ?? -1) + 1, slug, title_ar: title.ar, title_en: title.en, summary_ar: summary.ar, summary_en: summary.en, content_ar: content.ar, content_en: content.en, lesson_type: text(formData, "lesson_type", 20) || "text", status: "draft", video_url: videoUrlRaw || null, video_allow_external: formData.get("video_allow_external") === "on", checklist });
  if (error) back(courseId, "lesson-error");
  revalidatePath(`/dashboard/instructor/courses/${courseId}`);
  back(courseId, translationFailed ? "lesson-saved-no-translation" : "lesson-saved");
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

type LessonOrdering = Array<{ sectionId: string; lessonIds: string[] }>;

/** Returns an error status string, or null when the order was saved. */
async function saveLessonOrder(courseId: string, ordering: LessonOrdering): Promise<string | null> {
  if (!Array.isArray(ordering) || ordering.length > 500 || ordering.some((item) => !item || !uuid(item.sectionId) || !Array.isArray(item.lessonIds) || item.lessonIds.length > 2000 || item.lessonIds.some((lessonId) => !uuid(lessonId)))) return "ordering-invalid";
  const supabase = await createClient();
  const { data: sections } = await supabase.from("course_sections").select("id").eq("course_id", courseId).limit(500);
  const sectionIds = (sections ?? []).map((item) => item.id);
  if (ordering.length !== sectionIds.length || ordering.some((item) => !sectionIds.includes(item.sectionId))) return "ordering-invalid";
  const { data: lessons } = sectionIds.length ? await supabase.from("course_lessons").select("id,section_id").in("section_id", sectionIds).limit(5000) : { data: [] };
  const existingIds = (lessons ?? []).map((item) => item.id).sort();
  const submittedIds = ordering.flatMap((item) => item.lessonIds).sort();
  if (existingIds.length !== submittedIds.length || existingIds.some((id, index) => id !== submittedIds[index]) || new Set(submittedIds).size !== submittedIds.length) return "ordering-invalid";
  for (const group of ordering) for (const [index, lessonId] of group.lessonIds.entries()) {
    const { error } = await supabase.from("course_lessons").update({ section_id: group.sectionId, position: index }).eq("id", lessonId);
    if (error) return "ordering-save-error";
  }
  revalidatePath(`/dashboard/instructor/courses/${courseId}`);
  return null;
}

/** Returns an error status string, or null when the order was saved. */
async function saveSectionOrder(courseId: string, sectionIds: string[]): Promise<string | null> {
  if (!Array.isArray(sectionIds) || sectionIds.length > 500 || sectionIds.some((sectionId) => !uuid(sectionId))) return "ordering-invalid";
  const supabase = await createClient();
  const { data: sections } = await supabase.from("course_sections").select("id").eq("course_id", courseId).limit(500);
  const existingIds = (sections ?? []).map((item) => item.id).sort();
  const submittedIds = [...sectionIds].sort();
  if (existingIds.length !== submittedIds.length || existingIds.some((id, index) => id !== submittedIds[index]) || new Set(submittedIds).size !== submittedIds.length) return "ordering-invalid";
  // Atomic reorder: one SECURITY DEFINER RPC updates every section position
  // in a single UPDATE statement (see 20261130040000_reorder_sections.sql).
  // The RPC re-checks can_manage_course + exact set membership server-side.
  const { error } = await supabase.rpc("reorder_course_sections", { p_course_id: courseId, p_section_ids: sectionIds });
  if (error) return "section-ordering-save-error";
  revalidatePath(`/dashboard/instructor/courses/${courseId}`);
  return null;
}

export async function reorderCourseLessonsAction(formData: FormData) {
  await requireCourseManager();
  const courseId = text(formData, "course_id", 80);
  const orderingValue = text(formData, "ordering", 200000);
  if (!uuid(courseId)) back(courseId, "invalid");
  let ordering: LessonOrdering = [];
  try { ordering = JSON.parse(orderingValue); } catch { back(courseId, "ordering-invalid"); }
  const error = await saveLessonOrder(courseId, ordering);
  back(courseId, error ?? "lesson-reordered");
}

export async function reorderCourseSectionsAction(formData: FormData) {
  await requireCourseManager();
  const courseId = text(formData, "course_id", 80);
  const orderValue = text(formData, "section_order", 200000);
  if (!uuid(courseId)) back(courseId, "invalid");
  let sectionIds: string[] = [];
  try { sectionIds = JSON.parse(orderValue); } catch { back(courseId, "ordering-invalid"); }
  const error = await saveSectionOrder(courseId, sectionIds);
  back(courseId, error ?? "section-reordered");
}

/**
 * Drag-and-drop auto-save variants (Batch 26): same auth
 * (requireCourseManager) and same exact-set validation as the form
 * actions above, but they RETURN the result instead of redirecting so
 * the builder can keep the optimistic order on success and roll back
 * visibly on failure.
 */
export async function saveCourseLessonOrderAction(
  courseId: string,
  ordering: LessonOrdering
): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireCourseManager();
  if (!uuid(courseId)) return { ok: false, error: "invalid" };
  const error = await saveLessonOrder(courseId, ordering);
  return error ? { ok: false, error } : { ok: true };
}

export async function saveCourseSectionOrderAction(
  courseId: string,
  sectionIds: string[]
): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireCourseManager();
  if (!uuid(courseId)) return { ok: false, error: "invalid" };
  const error = await saveSectionOrder(courseId, sectionIds);
  return error ? { ok: false, error } : { ok: true };
}

export async function updateLessonContentAction(formData: FormData) {
  await requireCourseManager();
  const courseId = text(formData, "course_id", 80);
  const lessonId = text(formData, "lesson_id", 80);
  const slug = text(formData, "slug", 120).toLowerCase();
  if (!uuid(courseId) || !uuid(lessonId) || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) back(courseId, "invalid");
  // Write once: the empty side of each pair is auto-translated. At least
  // one title is required; a failed translation leaves the other side
  // empty and the notice says so (the publish gate will then refuse the
  // course until the creator types it manually — no fake content).
  const [title, summary, content] = await Promise.all([
    autoFillBilingual(text(formData, "title_ar", 160), text(formData, "title_en", 160)),
    autoFillBilingual(text(formData, "summary_ar"), text(formData, "summary_en")),
    autoFillBilingualHtml(sanitizeLessonHtml(text(formData, "content_ar", 100000)), sanitizeLessonHtml(text(formData, "content_en", 100000))),
  ]);
  const translationFailed = title.failed || summary.failed || content.failed;
  if (!title.ar && !title.en) back(courseId, "invalid");
  const videoUrlRaw = text(formData, "video_url", 2000);
  const videoUrl = videoUrlRaw ? parseVideoUrl(videoUrlRaw) : null;
  if (videoUrlRaw && (!videoUrl || videoUrl.kind === "invalid")) back(courseId, "invalid");
  const checklist = parseChecklist(text(formData, "checklist", 200000));
  const supabase = await createClient();
  const { data: lesson } = await supabase.from("course_lessons").select("id,section_id,status").eq("id", lessonId).maybeSingle();
  if (!lesson) back(courseId, "forbidden");
  const { data: section } = await supabase.from("course_sections").select("id,course_id").eq("id", lesson.section_id).eq("course_id", courseId).maybeSingle();
  if (!section) back(courseId, "forbidden");
  const payload = {
    title_ar: title.ar,
    title_en: title.en,
    slug,
    summary_ar: summary.ar,
    summary_en: summary.en,
    content_ar: content.ar,
    content_en: content.en,
    lesson_type: text(formData, "lesson_type", 20) || "text",
    status: ["draft", "published"].includes(text(formData, "status", 20)) ? text(formData, "status", 20) : "draft",
    video_url: videoUrlRaw || null,
    video_allow_external: formData.get("video_allow_external") === "on",
    checklist,
  };
  const { error } = await supabase.from("course_lessons").update(payload).eq("id", lessonId);
  if (error) back(courseId, "lesson-save-error");
  // New lesson published (draft -> published): notify every student
  // enrolled in the course. Only when the course itself is published —
  // students cannot open lessons of a draft course. Best-effort only:
  // notifyMany() never throws, so a missing notify_user RPC live can
  // never fail the lesson save. No notification on un-publish or edits.
  if (payload.status === "published" && lesson?.status !== "published") {
    const { data: course } = await supabase.from("courses").select("id,title_ar,title_en,status").eq("id", courseId).maybeSingle();
    if (course?.status === "published") {
      const { data: enrollments } = await supabase
        .from("course_enrollments")
        .select("student_id")
        .eq("course_id", courseId)
        .in("status", ["active", "completed"])
        .limit(1000);
      const studentIds = (enrollments ?? []).map((row) => row.student_id as string).filter(Boolean);
      if (studentIds.length > 0) {
        await notifyMany(supabase, studentIds, {
          titleAr: "درس جديد في دورتك",
          titleEn: "New lesson in your course",
          bodyAr: `تم نشر درس جديد «${title.ar}» في دورة «${course.title_ar}».`,
          bodyEn: `A new lesson "${title.en}" was published in "${course.title_en}".`
        });
      }
    }
  }
  revalidatePath(`/dashboard/instructor/courses/${courseId}`);
  revalidatePath(`/dashboard/instructor/courses/${courseId}/lessons/${lessonId}`);
  // D6 fix: the public course URL uses the course SLUG, not its UUID —
  // the old revalidatePath(`/courses/${courseId}`) was a silent no-op.
  const { data: courseRow } = await supabase.from("courses").select("slug").eq("id", courseId).maybeSingle();
  if (courseRow?.slug) revalidatePath(`/courses/${courseRow.slug}`);
  back(courseId, translationFailed ? "lesson-updated-no-translation" : "lesson-updated");
}

/** Attach an exam to a lesson (or detach it). The exam page then becomes
 *  the lesson's test: it unlocks after the checklist and shows the result.
 *  Redirects back to the lesson editor, not the course builder. */
export async function setLessonExamAction(formData: FormData): Promise<never> {
  await requireCourseManager();
  const courseId = text(formData, "course_id", 80);
  const lessonId = text(formData, "lesson_id", 80);
  const examId = text(formData, "exam_id", 80);
  const lessonUrl = `/dashboard/instructor/courses/${courseId}/lessons/${lessonId}`;
  if (!uuid(courseId) || !uuid(lessonId) || (examId && !uuid(examId))) redirect(`${lessonUrl}?status=invalid`);
  const supabase = await createClient();
  const { data: lesson } = await supabase.from("course_lessons").select("id,section_id").eq("id", lessonId).maybeSingle();
  const { data: section } = lesson ? await supabase.from("course_sections").select("id,course_id").eq("id", lesson.section_id).eq("course_id", courseId).maybeSingle() : { data: null };
  if (!section) redirect(`${lessonUrl}?status=forbidden`);
  if (examId) {
    const { data: exam } = await supabase.from("exams").select("id,course_id").eq("id", examId).eq("course_id", courseId).maybeSingle();
    if (!exam) redirect(`${lessonUrl}?status=forbidden`);
    const { error } = await supabase.from("exams").update({ lesson_id: lessonId }).eq("id", examId);
    if (error) redirect(`${lessonUrl}?status=error`);
    revalidatePath(lessonUrl);
    redirect(`${lessonUrl}?status=exam-attached`);
  }
  // Detach: only clear exams currently attached to THIS lesson.
  const { error } = await supabase.from("exams").update({ lesson_id: null }).eq("lesson_id", lessonId).eq("course_id", courseId);
  if (error) redirect(`${lessonUrl}?status=error`);
  revalidatePath(lessonUrl);
  redirect(`${lessonUrl}?status=exam-detached`);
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
