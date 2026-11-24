"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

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

export async function markLessonCompleteAction(formData: FormData): Promise<never> {
  const user = await requireUser();
  const courseSlug = text(formData, "course_slug");
  const lessonId = text(formData, "lesson_id");
  const lessonSlug = text(formData, "lesson_slug");
  const failure = `/courses/${courseSlug}/lessons/${lessonSlug}?status=error`;
  if (!user.roles.includes("student") || !validSlug(courseSlug) || !validSlug(lessonSlug) || !validUuid(lessonId)) redirect("/dashboard");

  const supabase = await createClient();
  const { data: course } = await supabase
    .from("courses")
    .select("id")
    .eq("slug", courseSlug)
    .eq("status", "published")
    .maybeSingle();
  if (!course) redirect(failure);

  const [{ data: enrollment }, { data: sections }] = await Promise.all([
    supabase.from("course_enrollments").select("id").eq("student_id", user.id).eq("course_id", course.id).in("status", ["active", "completed"]).limit(1).maybeSingle(),
    supabase.from("course_sections").select("id").eq("course_id", course.id).order("position", { ascending: true }).limit(500)
  ]);
  if (!enrollment || !sections?.length) redirect(failure);

  const sectionIds = sections.map((section) => section.id);
  const { data: lesson } = await supabase
    .from("course_lessons")
    .select("id")
    .eq("id", lessonId)
    .eq("slug", lessonSlug)
    .eq("status", "published")
    .in("section_id", sectionIds)
    .maybeSingle();
  if (!lesson) redirect(failure);

  const { data: existingRows, error: existingError } = await supabase
    .from("learning_progress")
    .select("id")
    .eq("student_id", user.id)
    .eq("lesson_id", lesson.id)
    .order("updated_at", { ascending: false })
    .limit(1);
  if (existingError) redirect(failure);

  const completedAt = new Date().toISOString();
  const progress = { progress_percent: 100, completed_at: completedAt, last_viewed_at: completedAt };
  const existing = existingRows?.[0];
  const result = existing
    ? await supabase.from("learning_progress").update(progress).eq("id", existing.id).eq("student_id", user.id)
    : await supabase.from("learning_progress").insert({ ...progress, student_id: user.id, lesson_id: lesson.id });
  if (result.error) redirect(failure);

  revalidatePath("/dashboard");
  revalidatePath(`/courses/${courseSlug}/lessons/${lessonSlug}`);
  redirect(`/courses/${courseSlug}/lessons/${lessonSlug}?status=completed`);
}
