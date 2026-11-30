-- =============================================================================
-- Nurse Academy — return an assignment submission for revision
-- Migration: 20261130070000_return_assignment_submission
--
-- STAGE ONLY. Non-destructive: no tables dropped, no rows deleted, no data
-- rewritten, no previously-applied migration replayed. Safe to re-run
-- (function uses `create or replace`).
--
-- What this adds:
--   * public.return_assignment_submission(p_submission_id uuid,
--     p_feedback text) — SECURITY DEFINER, the only path that sets a
--     submission's status to 'returned'. It mirrors
--     grade_assignment_submission() from
--     20261130010000_fix_grade_tampering_and_notifications.sql in gating
--     and validation style:
--       - requires a signed-in caller;
--       - loads the submission and its assignment; raises if either is
--         missing ('submission_not_found' / 'assignment_not_found');
--       - requires private.can_manage_course(assignment.course_id)
--         (admins included) — otherwise 'forbidden';
--       - feedback is capped at 5000 chars ('invalid_feedback');
--       - sets status = 'returned', feedback = coalesce(p_feedback, ''),
--         grade = NULL and graded_at = NULL. A returned submission is
--         NOT graded: clearing grade/graded_at prevents a stale grade
--         from showing next to a "returned" badge after the student
--         resubmits. Returns the submission id.
--     A returned submission keeps its text_answer so the student can see
--     what was sent back; resubmission itself goes through the existing
--     submit_assignment RPC, which enforces allow_resubmission.
--
-- Why an RPC (not a direct UPDATE): migration 20261130010000 revoked the
-- table-level UPDATE grant on assignment_submissions and re-granted UPDATE
-- only on (text_answer, storage_path) for authenticated users, so NOBODY
-- can change status / grade / feedback / graded_at through the PostgREST
-- API — not even a course manager under the submissions_manager_update
-- RLS policy. The RPC runs as the table owner and enforces
-- can_manage_course(), exactly like grade_assignment_submission().
--
-- No new RLS policy is needed by this migration: the function is
-- SECURITY DEFINER and bypasses RLS; reads keep using the existing
-- submissions_manager_read / submissions_self_read policies.
--
-- Dependencies (all already exist in the repo migrations):
--   - private.can_manage_course(target_course_id uuid) — boolean, SECURITY
--     DEFINER, set search_path = '' (20261124101500:201).
--   - public.assignment_submissions / public.assignments (20261124101500).
--
-- Conventions followed (same as 20261126080000 / 20261130010000):
--   - SECURITY DEFINER function with `set search_path = ''` and every
--     object schema-qualified (public.*, private.*, auth.uid()).
--   - `revoke all ... from public, anon;` then `grant execute ... to
--     authenticated;`
-- =============================================================================

begin;

create or replace function public.return_assignment_submission(
  p_submission_id uuid,
  p_feedback text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_submission public.assignment_submissions;
  v_assignment public.assignments;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  if p_submission_id is null then
    raise exception 'submission_not_found';
  end if;
  if char_length(coalesce(p_feedback, '')) > 5000 then
    raise exception 'invalid_feedback';
  end if;

  select * into v_submission
  from public.assignment_submissions
  where id = p_submission_id;
  if not found then
    raise exception 'submission_not_found';
  end if;

  select * into v_assignment
  from public.assignments
  where id = v_submission.assignment_id;
  if not found then
    raise exception 'assignment_not_found';
  end if;

  if not (select private.can_manage_course(v_assignment.course_id)) then
    raise exception 'forbidden';
  end if;

  update public.assignment_submissions
  set status = 'returned',
      feedback = coalesce(p_feedback, ''),
      grade = null,
      graded_at = null
  where id = v_submission.id;

  return v_submission.id;
end;
$$;

revoke all on function public.return_assignment_submission(uuid, text) from public, anon;
grant execute on function public.return_assignment_submission(uuid, text) to authenticated;

commit;

-- =============================================================================
-- VERIFICATION QUERIES (comments only — run manually as the roles shown;
-- do NOT paste them into a migration run)
-- =============================================================================
-- -- 1. The function exists, is SECURITY DEFINER, and is granted only to
-- --    authenticated (run as postgres / service role):
-- --    select proname, prosecdef, proconfig from pg_proc
-- --    where proname = 'return_assignment_submission';
-- --    -- ^ prosecdef must be true; proconfig must contain search_path=.
-- --    select grantee, privilege_type from information_schema.routine_privileges
-- --    where routine_name = 'return_assignment_submission';
-- --    -- ^ must list only authenticated (EXECUTE).
-- --
-- -- 2. Returning works only for a course manager, and clears the grade:
-- --    -- as the course teacher, with a real submitted submission id:
-- --    select public.return_assignment_submission('<submission_uuid>', 'أعد صياغة الفقرة الثانية');
-- --    -- ^ returns the submission id.
-- --    select id, status, grade, graded_at, feedback
-- --    from public.assignment_submissions where id = '<submission_uuid>';
-- --    -- ^ status = 'returned', grade IS NULL, graded_at IS NULL,
-- --    --   feedback = the text passed.
-- --    -- as the student who submitted it:
-- --    select public.return_assignment_submission('<submission_uuid>', 'x');
-- --    -- ^ must raise 'forbidden'.
-- --    -- as an authenticated user, with a missing id:
-- --    select public.return_assignment_submission('00000000-0000-0000-0000-000000000000', 'x');
-- --    -- ^ must raise 'submission_not_found'.
-- --    -- feedback over 5000 chars must raise 'invalid_feedback'.
-- --
-- -- 3. No direct UPDATE can set status = 'returned' (proves the RPC is
-- --    the only path — same grant narrowing as grade_assignment_submission):
-- --    -- as an authenticated course teacher:
-- --    update public.assignment_submissions set status = 'returned'
-- --    where id = '<submission_uuid>';
-- --    -- ^ must fail with "permission denied for table
-- --    --   assignment_submissions" (column status is not in the granted
-- --    --   UPDATE column list).
-- --
-- -- 4. Regression sanity — grading still works after this migration:
-- --    select public.grade_assignment_submission('<other_submission_uuid>', 8.5, 'Good work');
-- --    -- ^ as the course teacher: succeeds, status = 'graded'.
-- =============================================================================
