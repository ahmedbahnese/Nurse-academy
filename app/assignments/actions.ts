"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { MAX_ANSWER_CHARS } from "@/lib/assignments";
import { mapSubmitAssignmentRpcError } from "@/lib/error-mapping";
import { createClient } from "@/lib/supabase/server";

/**
 * Student assignment submission (text-only).
 *
 * The ONLY write path is the SECURITY DEFINER RPC
 * public.submit_assignment(p_assignment_id uuid, p_text text) returns uuid
 * (verified live 2026-11-30 ~01:20 EET). It enforces, server-side:
 *   - signed-in caller
 *   - text 1–20000 chars            -> 'invalid_answer'
 *   - assignment status='published' AND its course status='published'
 *                                     -> 'assignment_unavailable'
 *   - enrollment status active/completed -> 'enrollment_required'
 *   - deadline (due_at)             -> 'deadline_passed'
 *   - resubmission: a previous submission exists and allow_resubmission
 *     is false -> 'resubmission_not_allowed'; otherwise attempt_number
 *     increments.
 * It inserts text_answer + status='submitted' and returns the submission
 * id. It is TEXT-ONLY: there is no file / storage_path handling here, and
 * no assignment file upload exists in this codebase (out of scope).
 *
 * This action does NOT write to assignment_submissions directly, so a
 * student can never set grade / feedback / status from the client.
 */
function text(formData: FormData, key: string, max = 5000) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}
function uuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
function validSlug(value: string) {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
}

function back(slug: string, assignmentId: string, status: string): never {
  redirect(`/courses/${slug}/assignments/${assignmentId}?status=${status}`);
}

export async function submitAssignmentAction(formData: FormData): Promise<never> {
  const user = await requireUser();
  if (!user.roles.includes("student")) redirect("/dashboard?error=unauthorized");
  const slug = text(formData, "slug", 160);
  const assignmentId = text(formData, "assignment_id", 80);
  const answer = text(formData, "text_answer", MAX_ANSWER_CHARS);
  if (!validSlug(slug) || !uuid(assignmentId)) redirect("/dashboard?status=invalid");
  // Client-side hint (maxLength on the textarea) is not enforcement: the
  // RPC rejects anything outside 1–20000 chars. Check here too so an empty
  // or over-long answer never reaches the RPC as a silent no-op.
  if (answer.length < 1 || answer.length > MAX_ANSWER_CHARS) back(slug, assignmentId, "invalid-answer");

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("submit_assignment", {
    p_assignment_id: assignmentId,
    p_text: answer
  });
  if (error) back(slug, assignmentId, mapSubmitAssignmentRpcError(error));
  const submissionId = Array.isArray(data) ? data[0] : data;
  if (!submissionId) back(slug, assignmentId, "submit-error");

  revalidatePath(`/courses/${slug}`);
  revalidatePath(`/courses/${slug}/assignments/${assignmentId}`);
  revalidatePath("/dashboard");
  back(slug, assignmentId, "submitted");
}
