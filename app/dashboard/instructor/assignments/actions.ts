"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireCourseManager } from "@/lib/auth";
import { mapAssignmentRpcError } from "@/lib/error-mapping";
import { notifyUser } from "@/lib/notifications";
import { createClient } from "@/lib/supabase/server";

/**
 * Teacher / course-manager assignment management — the ONE actions file
 * for assignments (creation, editing, grading, returning). The per-course
 * pages under app/dashboard/instructor/courses/[id]/assignments/ import
 * from here; there is no second assignment-actions file.
 *
 * CREATION / EDITING — direct inserts/updates through the teacher's own
 * Supabase session, so RLS applies. NO new RLS policy was created for
 * this: migration 20261124101500:256 already has
 * `assignments_manager_manage` — `for all to authenticated
 * using ((select private.can_manage_course(course_id)))
 * with check ((select private.can_manage_course(course_id)))` — FOR ALL
 * covers INSERT, UPDATE and DELETE, and the `with check` clause gates
 * the inserted row's course_id through can_manage_course(). A manager
 * who is not a manager of this course gets a 42501 / RLS denial, mapped
 * below to an honest Arabic "permission not active" message.
 * (23505 / unique conflict is N/A here: assignments has no slug or other
 * user-supplied unique column — the only unique key is the generated id.)
 *
 * GRADING — the ONLY write path for grade / feedback / graded_at is the
 * SECURITY DEFINER RPC public.grade_assignment_submission(p_submission_id
 * uuid, p_grade numeric, p_feedback text) returns uuid (staged migration
 * 20261130010000_fix_grade_tampering_and_notifications — STAGED, NOT LIVE
 * YET as of 2026-11-30). It validates 0 <= grade <= the assignment's
 * max_score (public.assignments.max_score, numeric, default 100 —
 * confirmed live 2026-11-30; a NULL max_score falls back to 100) and
 * requires private.can_manage_course(assignment.course_id), sets
 * status='graded' and graded_at=now(). The UI shows the max_score next
 * to the grade input and validates against it too — the RPC is the
 * server-side backstop, not the only check.
 *
 * RETURNING — the ONLY write path for status='returned' is the SECURITY
 * DEFINER RPC public.return_assignment_submission(p_submission_id uuid,
 * p_feedback text) returns uuid (staged migration
 * 20261130070000_return_assignment_submission). Same gating as grading;
 * sets status='returned', feedback, grade=NULL, graded_at=NULL.
 *
 * NOTIFICATIONS — both grade and return notify the student through the
 * shared lib/notifications.ts helper (notifyUser), which NEVER throws:
 * notify_user is staged in the same migration and is not live yet, so a
 * missing RPC must not turn a successful grade/return into an error.
 * No direct write to assignment_submissions happens anywhere here.
 */

const ASSIGNMENT_STATUSES = ["draft", "published", "archived"] as const;

function text(formData: FormData, key: string, max = 5000) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}
/** Raw (unsliced) trimmed value, for length validation before saving. */
function rawText(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}
function uuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
function back(courseId: string, status: string): never {
  redirect(`/dashboard/instructor/courses/${courseId}/assignments?status=${status}`);
}
function backToForm(courseId: string, form: "new" | "edit", assignmentId: string | null, status: string): never {
  const base =
    form === "new"
      ? `/dashboard/instructor/courses/${courseId}/assignments/new`
      : `/dashboard/instructor/courses/${courseId}/assignments/${assignmentId}/edit`;
  redirect(`${base}?status=${status}`);
}

/** Map a direct assignments-table write error to a ?status= code. */
function saveStatus(error: { code?: string; message?: string }): string {
  if (error.code === "42501" || (error.message ?? "").includes("row-level security")) return "permission-not-active";
  if (error.code === "23505") return "save-error"; // No user-supplied unique column exists; unreachable in practice.
  return "save-error";
}

/** Shared validation for create + update. Returns the cleaned fields or null. */
function validateAssignmentFields(formData: FormData) {
  const titleAr = rawText(formData, "title_ar");
  const titleEn = rawText(formData, "title_en");
  const instructionsAr = rawText(formData, "instructions_ar");
  const instructionsEn = rawText(formData, "instructions_en");
  const dueRaw = rawText(formData, "due_at");
  const status = rawText(formData, "status");
  const allowResubmission = formData.get("allow_resubmission") === "on";
  const maxScoreRaw = rawText(formData, "max_score");
  const maxScore = Number(maxScoreRaw);
  if (!titleAr || !titleEn) return null;
  if (titleAr.length > 300 || titleEn.length > 300) return null;
  if (instructionsAr.length > 10000 || instructionsEn.length > 10000) return null;
  if (!ASSIGNMENT_STATUSES.includes(status as (typeof ASSIGNMENT_STATUSES)[number])) return null;
  // max_score (numeric, default 100 live): required, must be > 0.
  if (maxScoreRaw === "" || !Number.isFinite(maxScore) || maxScore <= 0) return null;
  let dueAt: string | null = null;
  if (dueRaw) {
    const parsed = new Date(dueRaw);
    if (Number.isNaN(parsed.getTime()) || parsed.getTime() <= Date.now()) return null;
    dueAt = parsed.toISOString();
  }
  return {
    title_ar: titleAr,
    title_en: titleEn,
    instructions_ar: instructionsAr,
    instructions_en: instructionsEn,
    due_at: dueAt,
    allow_resubmission: allowResubmission,
    max_score: maxScore,
    status: status as (typeof ASSIGNMENT_STATUSES)[number]
  };
}

async function loadCourse(courseId: string) {
  const supabase = await createClient();
  const { data: course } = await supabase
    .from("courses")
    .select("id,slug,title_ar,title_en")
    .eq("id", courseId)
    .maybeSingle();
  return { supabase, course: course as { id: string; slug: string | null } | null };
}

function revalidateAssignmentPages(courseId: string, courseSlug: string | null) {
  revalidatePath(`/dashboard/instructor/courses/${courseId}/assignments`);
  revalidatePath(`/dashboard/instructor/courses/${courseId}`);
  if (courseSlug) revalidatePath(`/courses/${courseSlug}`);
}

export async function createAssignmentAction(formData: FormData): Promise<never> {
  const user = await requireCourseManager();
  const courseId = text(formData, "course_id", 80);
  if (!uuid(courseId)) backToForm(courseId, "new", null, "invalid");
  const fields = validateAssignmentFields(formData);
  if (!fields) backToForm(courseId, "new", null, "invalid");
  const { supabase, course } = await loadCourse(courseId);
  if (!course) backToForm(courseId, "new", null, "permission-not-active");
  const { error } = await supabase.from("assignments").insert({
    course_id: courseId,
    created_by: user.id,
    ...fields
  });
  if (error) backToForm(courseId, "new", null, saveStatus(error));
  revalidateAssignmentPages(courseId, course.slug);
  back(courseId, "assignment-created");
}

export async function updateAssignmentAction(formData: FormData): Promise<never> {
  await requireCourseManager();
  const courseId = text(formData, "course_id", 80);
  const assignmentId = text(formData, "assignment_id", 80);
  if (!uuid(courseId) || !uuid(assignmentId)) back(courseId, "invalid");
  const fields = validateAssignmentFields(formData);
  if (!fields) backToForm(courseId, "edit", assignmentId, "invalid");
  const { supabase, course } = await loadCourse(courseId);
  if (!course) backToForm(courseId, "edit", assignmentId, "permission-not-active");
  const { error } = await supabase
    .from("assignments")
    .update({ ...fields, updated_at: new Date().toISOString() })
    .eq("id", assignmentId)
    .eq("course_id", courseId);
  if (error) backToForm(courseId, "edit", assignmentId, saveStatus(error));
  revalidateAssignmentPages(courseId, course.slug);
  back(courseId, "assignment-updated");
}

export async function gradeAssignmentSubmissionAction(formData: FormData): Promise<never> {
  await requireCourseManager();
  const courseId = text(formData, "course_id", 80);
  const submissionId = text(formData, "submission_id", 80);
  const gradeRaw = text(formData, "grade", 20);
  const feedback = text(formData, "feedback", 5000);
  if (!uuid(courseId) || !uuid(submissionId)) back(courseId, "invalid");
  const grade = Number(gradeRaw);
  if (gradeRaw === "" || !Number.isFinite(grade) || grade < 0) back(courseId, "invalid-grade");

  const supabase = await createClient();
  // Verify the submission belongs to this course before grading, so a
  // mismatched course_id can never redirect the teacher to the wrong page.
  // (The RPC re-checks can_manage_course() itself; this is only routing.)
  const { data: submission } = await supabase
    .from("assignment_submissions")
    .select("id,student_id,assignment_id")
    .eq("id", submissionId)
    .maybeSingle();
  if (!submission) back(courseId, "not-found");
  const { data: assignment } = await supabase
    .from("assignments")
    .select("id,course_id,title_ar,title_en,max_score")
    .eq("id", submission.assignment_id)
    .maybeSingle();
  if (!assignment || assignment.course_id !== courseId) back(courseId, "not-found");

  // Server-side cap: grade must not exceed the assignment's max_score
  // (numeric, default 100 live; NULL falls back to 100, same as the RPC).
  // The RPC re-checks this itself and raises 'invalid_grade' — this
  // pre-check only gives the teacher the precise "exceeds maximum" error.
  const maxScore = typeof assignment.max_score === "number" ? assignment.max_score : 100;
  if (grade > maxScore) back(courseId, "grade-too-high");

  const { error } = await supabase.rpc("grade_assignment_submission", {
    p_submission_id: submissionId,
    p_grade: grade,
    p_feedback: feedback
  });
  if (error) back(courseId, mapAssignmentRpcError(error));

  // Best-effort student notification via the shared helper, which never
  // throws: notify_user is staged, not live, and the grade already
  // succeeded and must stay succeeded even if notification fails.
  const assignmentTitle = assignment.title_ar || assignment.title_en || "الواجب";
  await notifyUser(supabase, {
    userId: submission.student_id,
    titleAr: "تم تصحيح واجبك",
    titleEn: "Your assignment was graded",
    bodyAr: `تم تصحيح واجب «${assignmentTitle}» وحصلت على الدرجة ${grade} من ${maxScore}.`,
    bodyEn: `Your assignment "${assignment.title_en || assignment.title_ar || "assignment"}" was graded: ${grade} out of ${maxScore}.`
  });

  revalidatePath(`/dashboard/instructor/courses/${courseId}/assignments`);
  revalidatePath(`/dashboard/instructor/courses/${courseId}`);
  back(courseId, "graded");
}

export async function returnAssignmentSubmissionAction(formData: FormData): Promise<never> {
  await requireCourseManager();
  const courseId = text(formData, "course_id", 80);
  const submissionId = text(formData, "submission_id", 80);
  const feedback = text(formData, "feedback", 5000);
  if (!uuid(courseId) || !uuid(submissionId)) back(courseId, "invalid");

  const supabase = await createClient();
  // Same routing verification as grading (the RPC re-checks
  // can_manage_course() itself; this only keeps the redirect honest).
  const { data: submission } = await supabase
    .from("assignment_submissions")
    .select("id,student_id,assignment_id")
    .eq("id", submissionId)
    .maybeSingle();
  if (!submission) back(courseId, "not-found");
  const { data: assignment } = await supabase
    .from("assignments")
    .select("id,course_id,title_ar,title_en")
    .eq("id", submission.assignment_id)
    .maybeSingle();
  if (!assignment || assignment.course_id !== courseId) back(courseId, "not-found");

  const { error } = await supabase.rpc("return_assignment_submission", {
    p_submission_id: submissionId,
    p_feedback: feedback
  });
  if (error) back(courseId, mapAssignmentRpcError(error));

  // Best-effort student notification via the shared helper (never throws):
  // the return already succeeded and must stay succeeded even if the
  // notification fails.
  const assignmentTitle = assignment.title_ar || assignment.title_en || "الواجب";
  await notifyUser(supabase, {
    userId: submission.student_id,
    titleAr: "أُعيد واجبك للمراجعة",
    titleEn: "Your assignment was returned for revision",
    bodyAr: `أعاد المعلّم واجب «${assignmentTitle}» للمراجعة.${feedback ? ` ملاحظاته: ${feedback}` : " راجع الملاحظات وأعد التسليم."}`,
    bodyEn: `Your assignment "${assignment.title_en || assignment.title_ar || "assignment"}" was returned for revision.${feedback ? ` Feedback: ${feedback}` : ""}`
  });

  revalidatePath(`/dashboard/instructor/courses/${courseId}/assignments`);
  revalidatePath(`/dashboard/instructor/courses/${courseId}`);
  back(courseId, "returned");
}
