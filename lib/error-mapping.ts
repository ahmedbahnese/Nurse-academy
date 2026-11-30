/**
 * Pure error → status-slug mappings for the server actions.
 *
 * These were inline, untestable branches inside `"use server"` modules
 * (only async functions may be exported from a server-action file, so the
 * mappings could not be imported by a test). Each function below is the
 * verbatim logic moved out of its action — the actions call these helpers
 * and behaviour is identical. Tests in tests/error-mapping.test.ts import
 * the real functions from here, never a re-implementation.
 *
 * Status slugs are the `?status=` / `?enroll=` values the pages render as
 * honest Arabic notices; they are part of the UI contract, so do not
 * rename a return value without updating the page that reads it.
 */

/** A Supabase/PostgREST error shape: only `code` / `message` are read. */
export type RpcError = {
  code?: string;
  message?: string;
};

/**
 * Enrollment insert (app/courses/actions.ts).
 * Postgres error code → `?enroll=` status:
 * - `23505` unique violation: a concurrent request enrolled the student
 *   first → "already".
 * - `42501` RLS / permission denial: the self-enroll policy is not in
 *   effect yet → "blocked" (honest Arabic error, never weakened client-side).
 * - anything else → "error".
 */
export function mapEnrollmentInsertError(
  error: { code?: string } | null | undefined,
): "already" | "blocked" | "error" {
  if (error?.code === "23505") return "already";
  if (error?.code === "42501") return "blocked";
  return "error";
}

/**
 * Student assignment submit RPC (app/assignments/actions.ts).
 * Maps the exact reasons raised by public.submit_assignment
 * (p_assignment_id uuid, p_text text) to the status slug the assignment
 * page renders. The RPC-missing check comes first: until staged migration
 * 20261130010000 is applied, PostgREST reports PGRST202 / "Could not find
 * the function" and the page must say so honestly instead of blaming the
 * student's answer.
 */
export function mapSubmitAssignmentRpcError(error: RpcError): string {
  const message = error.message ?? "";
  if (
    error.code === "PGRST202" ||
    message.includes("submit_assignment") ||
    message.includes("Could not find the function")
  )
    return "rpc-missing";
  if (message.includes("invalid_answer")) return "invalid-answer";
  if (message.includes("assignment_unavailable")) return "unavailable";
  if (message.includes("enrollment_required")) return "enrollment-required";
  if (message.includes("deadline_passed")) return "deadline-passed";
  if (message.includes("resubmission_not_allowed"))
    return "resubmission-not-allowed";
  return "submit-error";
}

/**
 * Teacher assignment grade / return RPCs
 * (app/dashboard/instructor/assignments/actions.ts).
 * One shared mapping: both RPCs raise the same reason vocabulary.
 * Maps the exact reasons raised by public.grade_assignment_submission
 * (p_submission_id uuid, p_grade numeric, p_feedback text) and
 * public.return_assignment_submission (p_submission_id uuid,
 * p_feedback text) to the status slug the grading page renders.
 * `submission_not_found` and `assignment_not_found` share one slug: the
 * page cannot tell the teacher which id was wrong, only that the target
 * is gone.
 *
 * Grade bounds (confirmed live 2026-11-30): public.assignments has a
 * max_score column (numeric, default 100; NULL falls back to 100) and
 * the grade RPC validates 0 <= grade <= max_score, raising
 * `invalid_grade` for either side — so `invalid-grade` here means
 * "below zero or above the assignment's maximum", and the grade action
 * additionally pre-checks the cap to return the precise
 * `grade-too-high` status. `invalid_feedback` is raised by the return
 * RPC when the feedback is missing/too long.
 */
export function mapAssignmentRpcError(error: RpcError): string {
  const message = error.message ?? "";
  if (
    error.code === "PGRST202" ||
    message.includes("grade_assignment_submission") ||
    message.includes("return_assignment_submission") ||
    message.includes("Could not find the function")
  )
    return "rpc-missing";
  if (message.includes("invalid_grade")) return "invalid-grade";
  if (message.includes("invalid_feedback")) return "invalid-feedback";
  if (message.includes("forbidden")) return "forbidden";
  if (
    message.includes("submission_not_found") ||
    message.includes("assignment_not_found")
  )
    return "not-found";
  return "grade-error";
}
