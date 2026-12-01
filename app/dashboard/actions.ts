"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { parseChecklist, isChecklistComplete } from "@/lib/checklist";

function text(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function validUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function validSlug(value: string) {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
}

export async function saveStudentProfileAction(formData: FormData): Promise<{ ok: boolean; message?: string }> {
  const user = await requireUser();
  if (!user.roles.includes("student")) return { ok: false, message: "Student profile editing is unavailable for this account." };

  const displayName = text(formData, "display_name").slice(0, 80);
  const preferredLanguage = text(formData, "preferred_language");
  if (!displayName || (preferredLanguage !== "ar" && preferredLanguage !== "en")) {
    return { ok: false, message: "Enter a name and choose a supported language." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ display_name: displayName, preferred_language: preferredLanguage })
    .eq("id", user.id);

  if (error) return { ok: false, message: "The profile could not be saved. Please try again." };
  revalidatePath("/dashboard");
  return { ok: true };
}

export async function updateStudentLanguageAction(language: "ar" | "en"): Promise<boolean> {
  const user = await requireUser();
  if (!user.roles.includes("student") || (language !== "ar" && language !== "en")) return false;
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ preferred_language: language }).eq("id", user.id);
  if (error) return false;
  revalidatePath("/dashboard");
  return true;
}

export async function markLessonCompleteAction(formData: FormData): Promise<{ ok: boolean; error?: "unauthorized" | "error" | "checklist-incomplete" }> {
  const user = await requireUser();
  const courseSlug = text(formData, "course_slug");
  const lessonId = text(formData, "lesson_id");
  const lessonSlug = text(formData, "lesson_slug");
  if (!user.roles.includes("student") || !validSlug(courseSlug) || !validSlug(lessonSlug) || !validUuid(lessonId)) return { ok: false, error: "unauthorized" };

  const supabase = await createClient();
  const { data: course } = await supabase
    .from("courses")
    .select("id")
    .eq("slug", courseSlug)
    .eq("status", "published")
    .maybeSingle();
  if (!course) return { ok: false, error: "error" };

  const [{ data: enrollment }, { data: sections }] = await Promise.all([
    supabase.from("course_enrollments").select("id").eq("student_id", user.id).eq("course_id", course.id).in("status", ["active", "completed"]).limit(1).maybeSingle(),
    supabase.from("course_sections").select("id").eq("course_id", course.id).order("position", { ascending: true }).limit(500)
  ]);
  if (!enrollment || !sections?.length) return { ok: false, error: "error" };

  const sectionIds = sections.map((section) => section.id);
  const { data: lesson } = await supabase
    .from("course_lessons")
    .select("id,checklist")
    .eq("id", lessonId)
    .eq("slug", lessonSlug)
    .eq("status", "published")
    .in("section_id", sectionIds)
    .maybeSingle();
  if (!lesson) return { ok: false, error: "error" };

  // The checklist comes before the test and before completion: a lesson
  // with checklist items cannot be marked complete until every item is
  // ticked. An empty checklist never blocks.
  const checklist = parseChecklist(lesson.checklist);
  if (checklist.length > 0) {
    const { data: doneRows } = await supabase
      .from("lesson_checklist_progress")
      .select("item_id")
      .eq("student_id", user.id)
      .eq("lesson_id", lesson.id)
      .eq("done", true)
      .limit(500);
    const doneIds = new Set((doneRows ?? []).map((row) => row.item_id as string));
    if (!isChecklistComplete(checklist, doneIds)) {
      return { ok: false, error: "checklist-incomplete" };
    }
  }

  const { data: existingRows, error: existingError } = await supabase
    .from("learning_progress")
    .select("id")
    .eq("student_id", user.id)
    .eq("lesson_id", lesson.id)
    .order("updated_at", { ascending: false })
    .limit(1);
  if (existingError) return { ok: false, error: "error" };

  const completedAt = new Date().toISOString();
  const progress = { progress_percent: 100, completed_at: completedAt, last_viewed_at: completedAt };
  const existing = existingRows?.[0];
  const result = existing
    ? await supabase.from("learning_progress").update(progress).eq("id", existing.id).eq("student_id", user.id)
    : await supabase.from("learning_progress").insert({ ...progress, student_id: user.id, lesson_id: lesson.id });
  if (result.error) return { ok: false, error: "error" };

  revalidatePath("/dashboard");
  revalidatePath(`/courses/${courseSlug}/lessons/${lessonSlug}`);
  return { ok: true };
}

/** Tick / untick one checklist item. The item must exist on the lesson;
 *  the row is the student's own (RLS enforces student_id = auth.uid()).
 *  Returns a result object instead of redirecting, so the lesson page can
 *  tick the item instantly (optimistic UI) without reloading from the top. */
export async function toggleChecklistItemAction(formData: FormData): Promise<{ ok: boolean; done?: boolean; error?: "unauthorized" | "error" }> {
  const user = await requireUser();
  const courseSlug = text(formData, "course_slug");
  const lessonId = text(formData, "lesson_id");
  const lessonSlug = text(formData, "lesson_slug");
  const itemId = text(formData, "item_id");
  const done = text(formData, "done") === "true";
  const lessonUrl = `/courses/${courseSlug}/lessons/${lessonSlug}`;
  if (!user.roles.includes("student") || !validSlug(courseSlug) || !validSlug(lessonSlug) || !validUuid(lessonId) || !itemId) return { ok: false, error: "unauthorized" };

  const supabase = await createClient();
  const { data: course } = await supabase.from("courses").select("id").eq("slug", courseSlug).eq("status", "published").maybeSingle();
  if (!course) return { ok: false, error: "error" };
  const { data: enrollment } = await supabase.from("course_enrollments").select("id").eq("student_id", user.id).eq("course_id", course.id).in("status", ["active", "completed"]).limit(1).maybeSingle();
  if (!enrollment) return { ok: false, error: "error" };
  const { data: sections } = await supabase.from("course_sections").select("id").eq("course_id", course.id).limit(500);
  const sectionIds = (sections ?? []).map((section) => section.id);
  const { data: lesson } = await supabase.from("course_lessons").select("id,checklist").eq("id", lessonId).eq("slug", lessonSlug).eq("status", "published").in("section_id", sectionIds).maybeSingle();
  if (!lesson) return { ok: false, error: "error" };
  const checklist = parseChecklist(lesson.checklist);
  if (!checklist.some((item) => item.id === itemId)) return { ok: false, error: "error" };

  const now = new Date().toISOString();
  const { error } = await supabase.from("lesson_checklist_progress").upsert(
    { lesson_id: lesson.id, student_id: user.id, item_id: itemId, done, done_at: done ? now : null, updated_at: now },
    { onConflict: "lesson_id,student_id,item_id" }
  );
  if (error) return { ok: false, error: "error" };
  revalidatePath(lessonUrl);
  return { ok: true, done };
}
