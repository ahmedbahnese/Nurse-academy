"use server";

// Lesson progress actions — Batch 26 (hang fix).
//
// These replace the copies in app/dashboard/actions.ts for the lesson
// page (that file is the dashboard worker's; its now-unused exports
// can be deleted there). Same gates, far fewer sequential waves:
//
//   toggleChecklistItemAction, before: requireUser (claims →
//   profile+roles) then course → enrollment → sections → lesson →
//   upsert = 5 sequential query waves after auth, plus a
//   revalidatePath(lesson) that made Next return a full lesson-page
//   RSC re-render in EVERY tick's response.
//   After: student gate ∥ cached public course structure (60s,
//   Batch 25), then enrollment ∥ lesson row in one wave, then the
//   upsert = 2 waves after auth, and no revalidatePath — the lesson
//   and course pages are force-dynamic (fresh on navigation anyway)
//   and the client updates ✓/counts locally (lib/checklist-progress).
//
//   markLessonCompleteAction, before: course → (enrollment ∥
//   sections) → lesson → checklist ticks → existing progress →
//   write = 6 waves after auth, plus router.refresh() on top of the
//   revalidate RSC payload (double re-render).
//   After: gate ∥ structure, then enrollment ∥ lesson ∥ ticks ∥
//   existing progress in ONE wave (every id is known up front),
//   then the write = 2 waves. revalidatePath stays (dashboard /
//   lesson freshness) and the client no longer also refreshes.
//
// Membership proof: the lesson must appear in the cached published
// structure for this course slug AND the fresh lesson row must be
// published with a section belonging to that structure — the same
// published-course/section/lesson chain as before, with the static
// half served from the 60s structure cache instead of 3 queries.
// Checklist item texts are read server-side only, as before.

import { revalidatePath } from "next/cache";
import { requireStudentId } from "@/lib/auth";
import { getPublicCourseStructure } from "@/lib/course-structure";
import { parseChecklist, isChecklistComplete } from "@/lib/checklist";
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

/** Tick / untick one checklist item. Optimistic on the client; this
 *  only persists. The item must exist on the lesson; the row is the
 *  student's own (RLS enforces student_id = auth.uid()). */
export async function toggleChecklistItemAction(
  formData: FormData
): Promise<{ ok: boolean; done?: boolean; error?: "unauthorized" | "error" }> {
  const courseSlug = text(formData, "course_slug");
  const lessonId = text(formData, "lesson_id");
  const lessonSlug = text(formData, "lesson_slug");
  const itemId = text(formData, "item_id");
  const done = text(formData, "done") === "true";
  if (!validSlug(courseSlug) || !validSlug(lessonSlug) || !validUuid(lessonId) || !itemId) {
    return { ok: false, error: "unauthorized" };
  }

  // Auth and the cached structure are independent — one wave.
  const [studentId, structure] = await Promise.all([
    requireStudentId(),
    getPublicCourseStructure(courseSlug)
  ]);
  if (!studentId) return { ok: false, error: "unauthorized" };
  if (!structure) return { ok: false, error: "error" };
  const lessonMeta = structure.lessons.find((item) => item.id === lessonId && item.slug === lessonSlug);
  if (!lessonMeta) return { ok: false, error: "error" };

  const supabase = await createClient();
  const [{ data: enrollment }, { data: lesson }] = await Promise.all([
    supabase
      .from("course_enrollments")
      .select("id")
      .eq("student_id", studentId)
      .eq("course_id", structure.course.id)
      .in("status", ["active", "completed"])
      .limit(1)
      .maybeSingle(),
    supabase
      .from("course_lessons")
      .select("id,section_id,checklist")
      .eq("id", lessonId)
      .eq("slug", lessonSlug)
      .eq("status", "published")
      .maybeSingle()
  ]);
  if (!enrollment || !lesson) return { ok: false, error: "error" };
  if (!structure.sections.some((section) => section.id === lesson.section_id)) {
    return { ok: false, error: "error" };
  }
  const checklist = parseChecklist(lesson.checklist);
  if (!checklist.some((item) => item.id === itemId)) return { ok: false, error: "error" };

  const now = new Date().toISOString();
  const { error } = await supabase.from("lesson_checklist_progress").upsert(
    { lesson_id: lesson.id, student_id: studentId, item_id: itemId, done, done_at: done ? now : null, updated_at: now },
    { onConflict: "lesson_id,student_id,item_id" }
  );
  if (error) return { ok: false, error: "error" };
  // Deliberately no revalidatePath: it would attach a full lesson
  // re-render to this response. The client already shows the ✓ and
  // broadcasts the new count; dynamic pages re-read on navigation.
  return { ok: true, done };
}

export async function markLessonCompleteAction(
  formData: FormData
): Promise<{ ok: boolean; error?: "unauthorized" | "error" | "checklist-incomplete" }> {
  const courseSlug = text(formData, "course_slug");
  const lessonId = text(formData, "lesson_id");
  const lessonSlug = text(formData, "lesson_slug");
  if (!validSlug(courseSlug) || !validSlug(lessonSlug) || !validUuid(lessonId)) {
    return { ok: false, error: "unauthorized" };
  }

  const [studentId, structure] = await Promise.all([
    requireStudentId(),
    getPublicCourseStructure(courseSlug)
  ]);
  if (!studentId) return { ok: false, error: "unauthorized" };
  if (!structure) return { ok: false, error: "error" };
  const lessonMeta = structure.lessons.find((item) => item.id === lessonId && item.slug === lessonSlug);
  if (!lessonMeta) return { ok: false, error: "error" };

  const supabase = await createClient();
  // Every id is known up front, so enrollment, the lesson row, the
  // checklist ticks and any existing progress row load in one wave
  // (the ticks/existing reads are speculative until the gate below,
  // but they cost no extra round-trip).
  const [{ data: enrollment }, { data: lesson }, { data: doneRows }, { data: existingRows, error: existingError }] =
    await Promise.all([
      supabase
        .from("course_enrollments")
        .select("id")
        .eq("student_id", studentId)
        .eq("course_id", structure.course.id)
        .in("status", ["active", "completed"])
        .limit(1)
        .maybeSingle(),
      supabase
        .from("course_lessons")
        .select("id,section_id,checklist")
        .eq("id", lessonId)
        .eq("slug", lessonSlug)
        .eq("status", "published")
        .maybeSingle(),
      supabase
        .from("lesson_checklist_progress")
        .select("item_id")
        .eq("student_id", studentId)
        .eq("lesson_id", lessonId)
        .eq("done", true)
        .limit(500),
      supabase
        .from("learning_progress")
        .select("id")
        .eq("student_id", studentId)
        .eq("lesson_id", lessonId)
        .order("updated_at", { ascending: false })
        .limit(1)
    ]);
  if (!enrollment || !lesson || existingError) return { ok: false, error: "error" };
  if (!structure.sections.some((section) => section.id === lesson.section_id)) {
    return { ok: false, error: "error" };
  }

  // The checklist comes before completion: a lesson with checklist
  // items cannot be marked complete until every item is ticked. An
  // empty checklist never blocks. (Unchanged gate.)
  const checklist = parseChecklist(lesson.checklist);
  if (checklist.length > 0) {
    const doneIds = new Set((doneRows ?? []).map((row) => row.item_id as string));
    if (!isChecklistComplete(checklist, doneIds)) {
      return { ok: false, error: "checklist-incomplete" };
    }
  }

  const completedAt = new Date().toISOString();
  const progress = { progress_percent: 100, completed_at: completedAt, last_viewed_at: completedAt };
  const existing = existingRows?.[0];
  const result = existing
    ? await supabase.from("learning_progress").update(progress).eq("id", existing.id).eq("student_id", studentId)
    : await supabase.from("learning_progress").insert({ ...progress, student_id: studentId, lesson_id: lesson.id });
  if (result.error) return { ok: false, error: "error" };

  revalidatePath("/dashboard");
  revalidatePath(`/courses/${courseSlug}/lessons/${lessonSlug}`);
  return { ok: true };
}

/** Batch 28 «تحديد الكل»: tick or untick EVERY checklist item of the
 *  lesson in one upsert (one request, no per-item churn). Same gates
 *  as the single toggle; header items are already filtered by
 *  parseChecklist, so they are never written. */
export async function setAllChecklistItemsAction(
  formData: FormData
): Promise<{ ok: boolean; done?: boolean; error?: "unauthorized" | "error" }> {
  const courseSlug = text(formData, "course_slug");
  const lessonId = text(formData, "lesson_id");
  const lessonSlug = text(formData, "lesson_slug");
  const done = text(formData, "done") === "true";
  if (!validSlug(courseSlug) || !validSlug(lessonSlug) || !validUuid(lessonId)) {
    return { ok: false, error: "unauthorized" };
  }
  const [studentId, structure] = await Promise.all([
    requireStudentId(),
    getPublicCourseStructure(courseSlug)
  ]);
  if (!studentId) return { ok: false, error: "unauthorized" };
  if (!structure) return { ok: false, error: "error" };
  const lessonMeta = structure.lessons.find((item) => item.id === lessonId && item.slug === lessonSlug);
  if (!lessonMeta) return { ok: false, error: "error" };

  const supabase = await createClient();
  const [{ data: enrollment }, { data: lesson }] = await Promise.all([
    supabase
      .from("course_enrollments")
      .select("id")
      .eq("student_id", studentId)
      .eq("course_id", structure.course.id)
      .in("status", ["active", "completed"])
      .limit(1)
      .maybeSingle(),
    supabase
      .from("course_lessons")
      .select("id,section_id,checklist")
      .eq("id", lessonId)
      .eq("slug", lessonSlug)
      .eq("status", "published")
      .maybeSingle()
  ]);
  if (!enrollment || !lesson) return { ok: false, error: "error" };
  if (!structure.sections.some((section) => section.id === lesson.section_id)) {
    return { ok: false, error: "error" };
  }
  const checklist = parseChecklist(lesson.checklist);
  if (checklist.length === 0) return { ok: true, done };

  const now = new Date().toISOString();
  const rows = checklist.map((item) => ({
    lesson_id: lesson.id,
    student_id: studentId,
    item_id: item.id,
    done,
    done_at: done ? now : null,
    updated_at: now
  }));
  const { error } = await supabase
    .from("lesson_checklist_progress")
    .upsert(rows, { onConflict: "lesson_id,student_id,item_id" });
  if (error) return { ok: false, error: "error" };
  return { ok: true, done };
}
