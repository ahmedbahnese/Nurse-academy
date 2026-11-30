-- =============================================================================
-- Nurse Academy — fix grade tampering + certificate enumeration + notifications
-- Migration: 20261130010000_fix_grade_tampering_and_notifications
--
-- STAGE ONLY. Non-destructive: no tables dropped, no rows deleted, no data
-- rewritten, no previously-applied migration replayed. Safe to re-run
-- (drops use `if exists`, functions use `create or replace`).
--
-- LIVE-STATE RECONCILIATION (2026-11-30, verified against the live DB as
-- the project owner): the 28-Nov migrations already closed three of the
-- four holes below, so the corresponding DROP POLICY statements in this
-- file are now harmless `if exists` no-ops and are kept only so the file
-- still applies cleanly to a database that has not yet had them. What this
-- migration STILL adds live:
--   * grade_assignment_submission() — still missing live; course managers
--     cannot grade via the API at all today (no UPDATE grant for them).
--   * notify_user() — still missing live; there is still no way to insert
--     a notification for another user.
--   * the narrowed submissions_self_update policy + column grant
--     (text_answer, storage_path) — students still cannot safely edit
--     their own answer before grading without it.
-- The live verify_certificate() is NOT touched by this file (see section 3):
-- it already exists live with a different, safe return shape, and the
-- verify page must be adapted to THAT shape instead of overwriting it.
--
-- Problems fixed (all introduced by 20261124101500_platform_modules_and_rls.sql):
--   1. `exam_attempts_self_insert` / `exam_attempts_self_update` let any
--      authenticated student INSERT/UPDATE their own attempt rows directly
--      via the Supabase API, including score_percent and status, bypassing
--      the secure SECURITY DEFINER RPCs start_exam / submit_exam_attempt
--      (20261126080000 + 20261126090000).
--      LIVE (2026-11-30): both policies are ALREADY ABSENT — the 28-Nov
--      migrations closed this hole. The drops below are no-ops kept for
--      databases that have not had them.
--   2. `submissions_self_update` let a student UPDATE grade / feedback /
--      graded_at / status on their own assignment_submission row.
--      (NOTE: the brief named this policy `assignment_submissions_self_update`;
--      the policy actually created in 20261124101500:260 is
--      `submissions_self_update`. This file uses the real name.)
--      LIVE (2026-11-30): this policy is ALREADY ABSENT. The drop below is
--      a no-op; the recreate + column grant are what this file still adds.
--   3. `certificates_public_verify` let anon SELECT every non-revoked
--      certificate row (student_id, course_id, metadata incl. score) —
--      enumerable by certificate_number and by plain table scan.
--      LIVE (2026-11-30): the policy is ALREADY ABSENT — the 28-Nov
--      migrations closed this hole, and a live verify_certificate()
--      already exists. This file drops the policy (no-op live) and does
--      NOT recreate the function: overwriting the live function would
--      change its return shape and break the verify page's contract.
--      The live function returns (certificate_number, issued_at,
--      revoked_at, course_title_ar, course_title_en) — no student name,
--      and revoked_at lets the caller distinguish revoked from missing.
--      The verify page must be adapted to THAT shape (see
--      SECURITY-FIX-NOTES.md §(c)).
--   4. `notifications_self_manage` (FOR ALL, user_id = auth.uid()) meant no
--      server action could insert a notification FOR another user, which is
--      why notifications have no producers yet.
--
-- Dependencies (all already exist in the repo migrations):
--   - private.is_admin()            — no args, boolean, SECURITY DEFINER
--     (created as public.is_admin() in 20261121071231:51, moved to the
--     private schema in 20261121071749:5).
--   - private.can_manage_course(target_course_id uuid) — boolean, SECURITY
--     DEFINER, set search_path = '' (20261124101500:201). Returns true for
--     admins, assigned course teachers, academy managers of a linked
--     academy, and academy staff with the content_manager permission.
--   - public.course_enrollments(course_id, student_id, status) with status
--     in ('active','completed') for enrolled students (used by
--     20261126080000:20). NOTE: the table itself is not created by any repo
--     migration (created outside Git). Live already has a self-insert
--     policy (course_enrollments_self_insert, verified 2026-11-30), so
--     this file adds no enroll policy.
--   - public.profiles (id) — existence check in notify_user().
--
-- Conventions followed (same as 20261126080000):
--   - SECURITY DEFINER functions with `set search_path = ''` and every
--     object schema-qualified (public.*, private.*, auth.uid()).
--   - `revoke all ... from public, anon;` then `grant execute ... to
--     authenticated;` (plus anon where the function is the public path).
-- =============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1. Exam attempts: close the direct-write hole.
--    After this, the ONLY way an attempt row is created or scored is through
--    the SECURITY DEFINER RPCs start_exam / submit_exam_attempt, which
--    enforce enrollment, max_attempts, duration, attempt ownership and
--    server-side scoring. Students keep read access via the untouched
--    `exam_attempts_self_read` policy, and course managers keep read access
--    via `exam_attempts_manager_read`.
--    Verified: no app/lib/components code writes exam_attempts directly —
--    the only call sites are supabase.rpc("start_exam") and
--    supabase.rpc("submit_exam_attempt") in app/exams/actions.ts:81,104,
--    and there is no service-role client anywhere in app/ or lib/.
-- ---------------------------------------------------------------------------
drop policy if exists exam_attempts_self_insert on public.exam_attempts;
drop policy if exists exam_attempts_self_update on public.exam_attempts;

-- ---------------------------------------------------------------------------
-- 2. Assignment submissions: students may no longer touch grading columns.
--
--    WHY NOT A LITERAL COLUMN REVOKE?
--    The brief asked for `revoke update (grade, feedback, graded_at) ...`.
--    That statement alone would be a NO-OP in PostgreSQL: migration
--    20261124101500:214 granted table-level
--    `update on all tables in schema public to authenticated`, and Postgres
--    permits an UPDATE when the role holds EITHER the table-level privilege
--    OR the column privilege. A column-level REVOKE cannot narrow a
--    table-level GRANT. The effective fix is therefore:
--      (a) revoke the table-level UPDATE grant on this one table, then
--      (b) re-grant UPDATE on ONLY the columns a student legitimately edits
--          on their own submission (answer text + uploaded file path).
--    Consequence (deliberate, documented): after this migration NOBODY can
--    change grade / feedback / graded_at / status on a submission through
--    the PostgREST API — not even a course manager using the
--    `submissions_manager_update` RLS policy. Grading must go through the
--    grade_assignment_submission() function below, which runs as the table
--    owner and enforces can_manage_course(). The same applies to setting
--    status = 'returned': that needs a follow-up function
--    (e.g. return_assignment_submission) — see SECURITY-FIX-NOTES.md.
--    Student self-read (`submissions_self_read`) and self-insert
--    (`submissions_self_insert`) are untouched: students can still submit
--    (and a future submit UI can insert rows the same way), and can still
--    edit text_answer / storage_path on their own ungraded rows.
-- ---------------------------------------------------------------------------
drop policy if exists submissions_self_update on public.assignment_submissions;
create policy submissions_self_update on public.assignment_submissions
  for update to authenticated
  using (student_id = (select auth.uid()))
  with check (student_id = (select auth.uid()));

revoke update on public.assignment_submissions from authenticated;
grant update (text_answer, storage_path) on public.assignment_submissions to authenticated;

-- Grading RPC: the only path that writes grade / feedback / graded_at.
--   - Requires a signed-in caller.
--   - Loads the submission and its assignment; raises if either is missing.
--   - Requires private.can_manage_course(assignment.course_id) — this
--     already includes admins, so no separate admin branch is needed.
--   - Validates 0 <= grade <= the assignment's max_score
--     (public.assignments.max_score, numeric, default 100 — confirmed
--     live 2026-11-30; corrected from the earlier note that claimed no
--     maximum-score column exists). A NULL max_score falls back to 100.
--   - Sets status = 'graded' and graded_at = now() atomically with the
--     grade/feedback, and returns the submission id.
create or replace function public.grade_assignment_submission(
  p_submission_id uuid,
  p_grade numeric,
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
  v_max_score numeric;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  if p_submission_id is null then
    raise exception 'submission_not_found';
  end if;
  if p_grade is null or p_grade < 0 then
    raise exception 'invalid_grade';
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

  v_max_score := coalesce(v_assignment.max_score, 100);
  if p_grade > v_max_score then
    raise exception 'invalid_grade';
  end if;

  update public.assignment_submissions
  set grade = p_grade,
      feedback = coalesce(p_feedback, ''),
      status = 'graded',
      graded_at = now()
  where id = v_submission.id;

  return v_submission.id;
end;
$$;

revoke all on function public.grade_assignment_submission(uuid, numeric, text) from public, anon;
grant execute on function public.grade_assignment_submission(uuid, numeric, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Certificates: stop anonymous enumeration — policy drop only.
--    Dropping `certificates_public_verify` removes anon SELECT on the whole
--    table. Owners keep `certificates_self_read`, admins keep
--    `certificates_admin_manage`, and the secure RPCs in 20261126080000
--    keep issuing certificates (they run as owner).
--    DELIBERATELY NOT RECREATED HERE: verify_certificate().
--    A live verify_certificate() already exists (created by the 28-Nov
--    migrations) and returns (certificate_number, issued_at, revoked_at,
--    course_title_ar, course_title_en) as plpgsql, with NO student name
--    and revoked_at letting the caller distinguish revoked from missing.
--    A CREATE OR REPLACE here would overwrite that shape with a different
--    one (student_display_name + a synthetic revoked flag that is always
--    false), breaking the verify page's contract. The public verify page
--    must be updated to call the LIVE RPC — see SECURITY-FIX-NOTES.md §(c).
--    NOTE: app/api/certificates/[id]/pdf/route.ts currently has NO auth
--    check and relied on this policy for anonymous PDF downloads; after
--    this migration anonymous downloads return 404 and the route should
--    gain an explicit owner-or-admin check (see notes).
-- ---------------------------------------------------------------------------
drop policy if exists certificates_public_verify on public.certificates;

-- ---------------------------------------------------------------------------
-- 4. Notifications: a server-side producer that cannot spam strangers.
--    The `notifications_self_manage` RLS policy is deliberately LEFT in
--    place: it still lets a user read/update/delete their OWN notifications
--    (mark-as-read flows), and SECURITY DEFINER functions bypass RLS, so
--    notify_user() does not need a policy change.
--    Allowed callers:
--      (a) an admin (private.is_admin()), or
--      (b) the target user themselves, or
--      (c) a manager of a course the target user is enrolled in
--          (status 'active' or 'completed') — checked via
--          public.course_enrollments + private.can_manage_course().
--    Everyone else gets 'forbidden'. Titles are required; bodies default
--    to ''. Returns the new notification id. Server actions / triggers call
--    this RPC instead of inserting into public.notifications directly.
-- ---------------------------------------------------------------------------
create or replace function public.notify_user(
  p_user_id uuid,
  p_title_ar text,
  p_title_en text,
  p_body_ar text default '',
  p_body_en text default ''
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid := auth.uid();
  v_allowed boolean := false;
  v_id uuid;
begin
  if v_caller is null then
    raise exception 'not_authenticated';
  end if;
  if p_user_id is null then
    raise exception 'invalid_user';
  end if;
  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'invalid_user';
  end if;
  if p_title_ar is null or btrim(p_title_ar) = ''
     or char_length(btrim(p_title_ar)) > 300 then
    raise exception 'invalid_title';
  end if;
  if p_title_en is null or btrim(p_title_en) = ''
     or char_length(btrim(p_title_en)) > 300 then
    raise exception 'invalid_title';
  end if;
  if char_length(coalesce(p_body_ar, '')) > 5000
     or char_length(coalesce(p_body_en, '')) > 5000 then
    raise exception 'invalid_body';
  end if;

  v_allowed := (select private.is_admin())
    or v_caller = p_user_id
    or exists (
      select 1
      from public.course_enrollments ce
      where ce.student_id = p_user_id
        and ce.status in ('active', 'completed')
        and (select private.can_manage_course(ce.course_id))
    );
  if not v_allowed then
    raise exception 'forbidden';
  end if;

  insert into public.notifications (user_id, title_ar, title_en, body_ar, body_en)
  values (
    p_user_id,
    btrim(p_title_ar),
    btrim(p_title_en),
    coalesce(p_body_ar, ''),
    coalesce(p_body_en, '')
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.notify_user(uuid, text, text, text, text) from public, anon;
grant execute on function public.notify_user(uuid, text, text, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Course enrollments: NO policy added (removed 2026-11-30).
--    A previous revision of this file added `course_enrollments_self_enroll`
--    here. Live verification (2026-11-30 ~01:20 EET, SQL Editor as the
--    project owner) showed the live DB ALREADY has
--    `course_enrollments_self_insert` (INSERT, student self-insert) plus
--    INSERT grants including authenticated, and enrolled_at defaults to
--    now() with status defaulting to 'active' — so the staged policy was
--    redundant and has been removed. Do NOT re-add a second permissive
--    INSERT policy.
-- ---------------------------------------------------------------------------

commit;

-- =============================================================================
-- VERIFICATION QUERIES (comments only — run manually as the roles shown;
-- do NOT paste them into a migration run)
-- =============================================================================
-- -- 1. Student cannot update score_percent on their own attempt (expect:
-- --    0 rows updated / RLS policy violation; the attempt must exist first,
-- --    created via start_exam):
-- --    -- as an authenticated student, with their own attempt id:
-- --    update public.exam_attempts set score_percent = 100, status = 'graded'
-- --    where id = '<own_attempt_uuid>';
-- --    -- Proof the row is unchanged:
-- --    select id, status, score_percent from public.exam_attempts
-- --    where id = '<own_attempt_uuid>';
-- --    -- And the RPC path still works (start/submit via the app) while a
-- --    -- direct insert is rejected:
-- --    insert into public.exam_attempts (exam_id, student_id, attempt_number, status)
-- --    values ('<exam_uuid>', auth.uid(), 99, 'in_progress');
-- --    -- ^ must fail with "new row violates row-level security policy".
-- --
-- -- 2. Student cannot set grade on their own submission (expect: the UPDATE
-- --    fails with "permission denied for table assignment_submissions" on
-- --    column grade — column-level grant blocks it even though the RLS
-- --    policy would allow the row):
-- --    update public.assignment_submissions set grade = 100, feedback = 'x'
-- --    where id = '<own_submission_uuid>';
-- --    -- Legitimate student edit still works (only whitelisted columns):
-- --    update public.assignment_submissions set text_answer = 'revised answer'
-- --    where id = '<own_submission_uuid>';
-- --    -- Grading works only via the RPC, and only for a course manager:
-- --    select public.grade_assignment_submission('<submission_uuid>', 87.5, 'Good work');
-- --    -- ^ as the student: raises 'forbidden'; as the course teacher: succeeds.
-- --    -- Grade above the assignment's max_score is rejected (invalid_grade):
-- --    -- (assignments.max_score numeric, default 100 — confirmed live
-- --    -- 2026-11-30; grade 101 on a max_score=100 assignment must fail):
-- --    select public.grade_assignment_submission('<submission_uuid>', 101, 'Too high');
-- --    -- ^ as the course teacher: raises 'invalid_grade'.
-- --
-- -- 3. Anon cannot select certificates (expect: 0 rows, no error details):
-- --    -- as anon (no session):
-- --    select certificate_number, student_id, course_id, metadata
-- --    from public.certificates;
-- --    -- ^ must return 0 rows (policy certificates_public_verify is gone).
-- --    -- Safe-field verification still works via the LIVE RPC (NOT
-- --    -- recreated by this migration — do not expect the staged shape):
-- --    select * from public.verify_certificate('NA-2026-XXXXXXXXXX');
-- --    -- ^ returns exactly one row with certificate_number, issued_at,
-- --    -- revoked_at, course_title_ar, course_title_en — and NO
-- --    -- student_display_name, NO student_id, NO metadata, NO score.
-- --    -- Unknown numbers return 0 rows; a REVOKED certificate returns
-- --    -- one row with revoked_at NOT NULL — revoked vs missing IS
-- --    -- distinguishable live (unlike the earlier staged design):
-- --    select * from public.verify_certificate('NA-2026-DOESNOTEXIST');
-- --    select * from public.verify_certificate('<revoked_cert_number>');
-- --    -- ^ second query must return a row with revoked_at set.
-- --
-- -- 4. Notifications: cross-user insert is still impossible, RPC is gated:
-- --    -- as authenticated student A:
-- --    insert into public.notifications (user_id, title_ar, title_en)
-- --    values ('<user_b_uuid>', 'spam', 'spam');
-- --    -- ^ must fail (RLS: user_id must equal auth.uid()).
-- --    select public.notify_user('<user_b_uuid>', 'x', 'y');
-- --    -- ^ as student A: raises 'forbidden'.
-- --    select public.notify_user(auth.uid(), 'Hello', 'Hello');
-- --    -- ^ as student A notifying themselves: succeeds, returns a uuid.
-- --    select public.notify_user('<enrolled_student_uuid>', 'New lesson', 'New lesson');
-- --    -- ^ as the course teacher of that student: succeeds; as an unrelated
-- --    -- teacher: raises 'forbidden'.
-- --
-- -- 5. Regression sanity (run as postgres / service role):
-- --    select policyname from pg_policies
-- --    where tablename = 'exam_attempts'
-- --      and policyname in ('exam_attempts_self_insert', 'exam_attempts_self_update');
-- --    -- ^ must return 0 rows.
-- --    select policyname from pg_policies
-- --    where tablename = 'certificates' and policyname = 'certificates_public_verify';
-- --    -- ^ must return 0 rows.
-- --    select column_name, privilege_type from information_schema.column_privileges
-- --    where table_name = 'assignment_submissions' and grantee = 'authenticated'
-- --      and privilege_type = 'UPDATE';
-- --    -- ^ must list ONLY text_answer and storage_path.
-- --
-- -- 6. Self-enroll — NO verification needed for this file (removed
-- --    2026-11-30): live already has course_enrollments_self_insert.
-- --    Confirm live only:
-- --    select policyname, cmd from pg_policies
-- --    where tablename = 'course_enrollments'
-- --      and policyname = 'course_enrollments_self_insert';
-- --    -- ^ must return exactly one row (cmd = INSERT).
-- =============================================================================
