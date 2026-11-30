-- =============================================================================
-- Nurse Academy — manual grading for essay exam answers
-- Migration: 20261130030000_grade_essay
--
-- STAGE ONLY. Non-destructive: no tables dropped, no rows deleted, no data
-- rewritten, no previously-applied migration replayed. Safe to re-run
-- (functions use `create or replace`; grants are idempotent).
--
-- WHY THIS EXISTS
-- Essay answers are stored, ungraded, inside `exam_attempts.answers`
-- (jsonb, keyed by question uuid — see "Answer storage" below), and
-- `submit_exam_attempt` (20261126090000) counts an essay question's points
-- in the exam total but never awards any of them, so an exam with essays
-- is auto-"graded" the moment it is submitted with every essay worth 0.
-- Until now publishing was blocked for any exam containing an essay
-- question (app/exams/actions.ts `updateExamStatusAction`) precisely
-- because no manual-grading path existed. This migration adds that path,
-- and the publish gate is relaxed in the same change (see the app code).
--
-- ANSWER STORAGE (confirmed from 20261126080000 + 20261126090000 +
-- app/exams/actions.ts `submitExamAction`):
--   * `exam_attempts.answers` jsonb, one entry per answered question,
--     keyed by the question uuid as text.
--   * Single-answer types (mcq / true_false / essay) store
--     `{ "answer": "<text, max 500 chars>" }` — an essay answer is just
--     the student's raw text under the `answer` key.
--   * multiple_choice stores `{ "answers": ["option-a", ...] }`.
--   * A question the student left blank has NO entry at all.
--   * `exam_attempts.status` after submit is 'graded' (on time) or
--     'expired' (past duration); the column also allows 'submitted' and
--     'in_progress', but no code path writes 'submitted'.
--   * The per-question maximum is `exam_questions.points` (numeric > 0).
--
-- WHAT THIS MIGRATION ADDS
--   1. public.grade_essay_answer(p_attempt_id, p_question_id, p_score,
--      p_feedback) — the ONLY write path for essay scores. SECURITY
--      DEFINER, set search_path = '', granted to authenticated only.
--      Exact behavior:
--        - Raises 'not_authenticated' with no signed-in caller.
--        - Raises 'attempt_not_found' / 'question_not_found' for unknown
--          ids, and 'question_not_found' if the question belongs to a
--          different exam than the attempt.
--        - Raises 'not_essay' if the question is not type 'essay'.
--        - Raises 'attempt_not_gradable' unless the attempt status is
--          'graded' or 'submitted' — in-progress attempts have no
--          submitted answers yet, and 'expired' attempts stay failed by
--          the exam's own duration rule (grading an essay on a timed-out
--          attempt must not resurrect it).
--        - Raises 'invalid_score' unless 0 <= p_score <=
--          exam_questions.points for that question, and 'invalid_feedback'
--          if feedback exceeds 5000 chars.
--        - Raises 'forbidden' unless private.can_manage_course() holds
--          for the exam's course (admins, assigned course teachers,
--          academy managers of a linked academy, academy staff with the
--          content_manager permission — 20261124101500:201). No separate
--          admin branch is needed; can_manage_course already includes
--          admins.
--        - Writes the grade INTO the same answers entry, preserving the
--          student's text: the entry becomes
--            { "answer": "<student text>",
--              "manual_score": <numeric>,
--              "manual_feedback": "<text>",
--              "graded_by": "<grader uuid>",
--              "graded_at": "<timestamptz>" }
--          Re-grading the same answer overwrites manual_score /
--          manual_feedback / graded_by / graded_at and recomputes again.
--        - Recomputes the attempt score from scratch with the SAME
--          auto-grading rules as submit_exam_attempt (mcq / true_false
--          exact-match on answer_key, multiple_choice sorted-array
--          equality), PLUS each essay's manual_score where one exists
--          (an ungraded essay still counts 0). score_percent is
--          round(score / total * 100, 2); passed is
--          score_percent >= exams.pass_percent; status is set back to
--          'graded' and graded_at to now(). submitted_at is untouched.
--        - If the recomputed result passes AND all published lessons of
--          the course are complete for the student, a certificate is
--          issued with the same upsert as submit_exam_attempt
--          (on conflict (student_id, course_id) refresh metadata).
--          It NEVER revokes a certificate: if a certificate was already
--          issued on the auto-score pass and a later manual grade drops
--          the student below the pass mark, the certificate stays —
--          revocation is a separate admin decision, not a grading
--          side effect.
--        - Returns (attempt_id, score_percent, passed, certificate_id)
--          — the same shape as submit_exam_attempt — so the caller can
--          show the new result. The row is locked FOR UPDATE while the
--          grade + recompute run, so two graders cannot race each other.
--   2. public.list_essay_answers_for_grading(p_course_id) — the read path
--      for the teacher grading list. SECURITY DEFINER, granted to
--      authenticated only. Needed because the profiles RLS policy
--      (`profiles_read_self_or_admin`, 20261121071231) lets a non-admin
--      teacher read ONLY their own profile row, so a plain SELECT cannot
--      show student names on a grading list. This function runs as the
--      table owner, is gated by the same can_manage_course() check, and
--      returns ONLY the fields a grader needs: attempt/exam/question
--      ids, exam title, question prompt + points, student id/name/email,
--      the submitted essay text, any existing manual score/feedback/
--      graded_at, the attempt's current score_percent, attempt number
--      and submitted_at. It NEVER returns answer_key. Rows are ungraded
--      first, then oldest submitted first. Only attempts with status
--      'graded'/'submitted' that actually contain an answer entry for
--      that essay question are listed.
--
-- WHAT THIS MIGRATION DELIBERATELY DOES NOT DO
--   * It does NOT narrow the `exam_attempts` table-level grants or add a
--     manager UPDATE policy: students must never write their own attempt
--     scores, and the live 28-Nov migrations already removed the
--     self insert/update policies (see the staged 20261130010000 notes).
--     All grading goes through grade_essay_answer(); no client-side or
--     direct-table score write exists anywhere in the app.
--   * It does NOT touch assignment grading (grade_assignment_submission
--     lives in the staged 20261130010000 migration), certificates,
--     notifications, CMS/media, or opportunities.
--
-- Dependencies (all already exist in the repo migrations):
--   - private.can_manage_course(target_course_id uuid) — boolean,
--     SECURITY DEFINER, set search_path = '' (20261124101500:201).
--   - public.exam_attempts / public.exams / public.exam_questions /
--     public.profiles / public.certificates / public.course_lessons /
--     public.course_sections / public.learning_progress
--     (tables + columns as created in 20261124101500).
--   - The certificate upsert mirrors submit_exam_attempt
--     (20261126090000), including the (student_id, course_id) unique
--     constraint on public.certificates.
--
-- Conventions followed (same as 20261126080000 / 20261130010000):
--   - SECURITY DEFINER functions with `set search_path = ''` and every
--     object schema-qualified (public.*, private.*, auth.uid()).
--   - `revoke all ... from public, anon;` then `grant execute ... to
--     authenticated;`.
-- =============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1. grade_essay_answer(): the only path that writes an essay score.
-- ---------------------------------------------------------------------------
create or replace function public.grade_essay_answer(
  p_attempt_id uuid,
  p_question_id uuid,
  p_score numeric,
  p_feedback text
)
returns table (attempt_id uuid, score_percent numeric, passed boolean, certificate_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_attempt public.exam_attempts;
  v_exam public.exams;
  v_question public.exam_questions;
  v_answers jsonb;
  v_entry jsonb;
  v_total numeric := 0;
  v_score numeric := 0;
  v_manual numeric;
  v_now timestamptz := now();
  v_passed boolean := false;
  v_certificate_id uuid;
  v_certificate_number text;
  v_all_lessons_complete boolean := false;
  v_q record;
  v_normalized jsonb;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  if p_attempt_id is null or p_question_id is null then
    raise exception 'attempt_not_found';
  end if;
  if p_score is null or p_score < 0 then
    raise exception 'invalid_score';
  end if;
  if char_length(coalesce(p_feedback, '')) > 5000 then
    raise exception 'invalid_feedback';
  end if;

  select * into v_attempt
  from public.exam_attempts
  where id = p_attempt_id
  for update;
  if not found then
    raise exception 'attempt_not_found';
  end if;
  if v_attempt.status not in ('graded', 'submitted') then
    raise exception 'attempt_not_gradable';
  end if;

  select * into v_question
  from public.exam_questions
  where id = p_question_id;
  if not found then
    raise exception 'question_not_found';
  end if;
  if v_question.exam_id <> v_attempt.exam_id then
    raise exception 'question_not_found';
  end if;
  if v_question.question_type <> 'essay' then
    raise exception 'not_essay';
  end if;
  if p_score > v_question.points then
    raise exception 'invalid_score';
  end if;

  select * into v_exam
  from public.exams
  where id = v_attempt.exam_id;
  if not found then
    raise exception 'exam_not_found';
  end if;
  if not (select private.can_manage_course(v_exam.course_id)) then
    raise exception 'forbidden';
  end if;

  -- Store the manual grade inside the same answers entry, preserving the
  -- student's text (jsonb || keeps the existing "answer" key).
  v_entry := coalesce(v_attempt.answers -> v_question.id::text, '{}'::jsonb)
    || jsonb_build_object(
      'manual_score', p_score,
      'manual_feedback', coalesce(p_feedback, ''),
      'graded_by', auth.uid(),
      'graded_at', v_now
    );
  v_answers := jsonb_set(
    coalesce(v_attempt.answers, '{}'::jsonb),
    array[v_question.id::text],
    v_entry,
    true
  );

  -- Recompute the whole attempt from scratch: the same auto-grading rules
  -- as submit_exam_attempt, plus each essay's manual_score where present.
  for v_q in
    select id, question_type, points, answer_key
    from public.exam_questions
    where exam_id = v_attempt.exam_id
  loop
    v_total := v_total + v_q.points;
    if v_q.question_type = 'essay' then
      v_manual := (v_answers -> v_q.id::text ->> 'manual_score')::numeric;
      if v_manual is not null then
        v_score := v_score + v_manual;
      end if;
    elsif v_q.question_type = 'multiple_choice' then
      select coalesce(jsonb_agg(value order by value), '[]'::jsonb)
        into v_normalized
        from jsonb_array_elements_text(
          coalesce(v_answers -> v_q.id::text -> 'answers', '[]'::jsonb)
        );
      if v_normalized = (v_q.answer_key -> 'answers') then
        v_score := v_score + v_q.points;
      end if;
    elsif (v_answers -> v_q.id::text ->> 'answer') is not null
      and (v_answers -> v_q.id::text ->> 'answer') = (v_q.answer_key ->> 'answer') then
      v_score := v_score + v_q.points;
    end if;
  end loop;
  if v_total = 0 then
    raise exception 'exam_has_no_questions';
  end if;
  v_score := round((v_score / v_total) * 100, 2);
  v_passed := v_score >= v_exam.pass_percent;

  update public.exam_attempts
  set answers = v_answers,
      score_percent = v_score,
      status = 'graded',
      graded_at = v_now
  where id = v_attempt.id;

  -- Certificate on a newly passing result only; never revokes (mirrors
  -- submit_exam_attempt, including the lesson-completion precondition).
  if v_passed then
    select not exists (
      select 1
      from public.course_lessons l
      join public.course_sections s on s.id = l.section_id
      where s.course_id = v_exam.course_id
        and l.status = 'published'
        and not exists (
          select 1
          from public.learning_progress lp
          where lp.lesson_id = l.id
            and lp.student_id = v_attempt.student_id
            and (lp.completed_at is not null or lp.progress_percent >= 100)
        )
    ) into v_all_lessons_complete;
    if v_all_lessons_complete then
      v_certificate_number := 'NA-' || to_char(v_now, 'YYYY') || '-' || upper(substr(md5(random()::text || v_now::text), 1, 10));
      insert into public.certificates (certificate_number, student_id, course_id, metadata)
      values (
        v_certificate_number,
        v_attempt.student_id,
        v_exam.course_id,
        jsonb_build_object('issued_by', 'exam_completion', 'exam_id', v_exam.id, 'score_percent', v_score)
      )
      on conflict (student_id, course_id) do update set metadata = excluded.metadata
      returning id into v_certificate_id;
    end if;
  end if;

  return query select v_attempt.id, v_score, v_passed, v_certificate_id;
end;
$$;

revoke all on function public.grade_essay_answer(uuid, uuid, numeric, text) from public, anon;
grant execute on function public.grade_essay_answer(uuid, uuid, numeric, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. list_essay_answers_for_grading(): the teacher's grading queue.
--    SECURITY DEFINER only because profiles are self-or-admin readable
--    (20261121071231) and a non-admin teacher otherwise cannot see student
--    names. Gated by the same can_manage_course() check; returns no
--    answer_key and no rows outside the caller's own courses.
-- ---------------------------------------------------------------------------
create or replace function public.list_essay_answers_for_grading(p_course_id uuid)
returns table (
  attempt_id uuid,
  attempt_number integer,
  exam_id uuid,
  exam_title_ar text,
  question_id uuid,
  prompt_ar text,
  prompt_en text,
  points numeric,
  student_id uuid,
  student_name text,
  student_email text,
  answer_text text,
  manual_score numeric,
  manual_feedback text,
  manual_graded_at timestamptz,
  attempt_score_percent numeric,
  submitted_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  if p_course_id is null then
    raise exception 'invalid_course';
  end if;
  if not (select private.can_manage_course(p_course_id)) then
    raise exception 'forbidden';
  end if;

  return query
  select
    a.id,
    a.attempt_number,
    e.id,
    e.title_ar,
    q.id,
    q.prompt_ar,
    q.prompt_en,
    q.points,
    a.student_id,
    coalesce(p.display_name, ''),
    p.email,
    a.answers -> q.id::text ->> 'answer',
    (a.answers -> q.id::text ->> 'manual_score')::numeric,
    a.answers -> q.id::text ->> 'manual_feedback',
    (a.answers -> q.id::text ->> 'graded_at')::timestamptz,
    a.score_percent,
    a.submitted_at
  from public.exam_attempts a
  join public.exams e on e.id = a.exam_id
  join public.exam_questions q on q.exam_id = a.exam_id and q.question_type = 'essay'
  left join public.profiles p on p.id = a.student_id
  where e.course_id = p_course_id
    and a.status in ('graded', 'submitted')
    and (a.answers ? q.id::text)
  order by
    (a.answers -> q.id::text ->> 'manual_score') is not null,
    a.submitted_at asc nulls last,
    q.position asc;
end;
$$;

revoke all on function public.list_essay_answers_for_grading(uuid) from public, anon;
grant execute on function public.list_essay_answers_for_grading(uuid) to authenticated;

commit;

-- =============================================================================
-- VERIFICATION QUERIES (comments only — run manually as the roles shown;
-- do NOT paste them into a migration run)
-- =============================================================================
-- -- 0. Functions exist with the right shape (as postgres / service role):
-- --    select proname, prosecdef, pg_get_function_arguments(oid)
-- --    from pg_proc where proname in ('grade_essay_answer',
-- --    'list_essay_answers_for_grading');
-- --    -- ^ both rows must show prosecdef = true.
-- --
-- -- 1. Teacher grades an essay (needs a submitted attempt with an essay
-- --    answer; attempt must be status 'graded', exam must contain the
-- --    essay question with points = e.g. 5):
-- --    -- as the course teacher:
-- --    select * from public.grade_essay_answer(
-- --      '<attempt_uuid>', '<essay_question_uuid>', 4, 'إجابة جيدة، ينقصها مثال');
-- --    -- ^ returns one row: score_percent recomputed with 4/5 for the
-- --    essay, passed true/false vs the exam pass_percent.
-- --    -- Proof the student's text survived and the grade is stored:
-- --    select answers -> '<essay_question_uuid>' from public.exam_attempts
-- --    where id = '<attempt_uuid>';
-- --    -- ^ must contain "answer" (original text) AND "manual_score" = 4
-- --    AND "manual_feedback" AND "graded_by" AND "graded_at".
-- --    -- Score above the question max must fail:
-- --    select * from public.grade_essay_answer(
-- --      '<attempt_uuid>', '<essay_question_uuid>', 99, 'too high');
-- --    -- ^ raises 'invalid_score'.
-- --    -- Grading a non-essay question must fail:
-- --    select * from public.grade_essay_answer(
-- --      '<attempt_uuid>', '<mcq_question_uuid>', 1, 'x');
-- --    -- ^ raises 'not_essay'.
-- --    -- Grading an in_progress / expired attempt must fail:
-- --    select * from public.grade_essay_answer(
-- --      '<in_progress_or_expired_attempt_uuid>', '<essay_question_uuid>', 1, 'x');
-- --    -- ^ raises 'attempt_not_gradable'.
-- --
-- -- 2. Students cannot grade (expect 'forbidden'):
-- --    -- as the student who owns the attempt:
-- --    select * from public.grade_essay_answer(
-- --      '<own_attempt_uuid>', '<essay_question_uuid>', 5, 'self grade');
-- --    -- ^ raises 'forbidden' — and the attempt row is unchanged:
-- --    select score_percent, status from public.exam_attempts
-- --    where id = '<own_attempt_uuid>';
-- --    -- Direct table write is still impossible for students (live
-- --    self-update policy already removed; on a from-Git DB the policy
-- --    would allow the row but the RPC is the only graded path in the
-- --    app — see the staged 20261130010000 notes):
-- --    update public.exam_attempts set score_percent = 100
-- --    where id = '<own_attempt_uuid>';
-- --    -- ^ must fail (RLS) or, where the old policy still exists, must
-- --    never be done by the app — no app code writes exam_attempts.
-- --
-- -- 3. Grading queue lists ungraded first (as the course teacher):
-- --    select attempt_id, exam_title_ar, student_name, manual_score
-- --    from public.list_essay_answers_for_grading('<course_uuid>');
-- --    -- ^ rows with manual_score NULL come first; student_name is the
-- --    profile display_name even though the teacher cannot SELECT
-- --    profiles directly; no answer_key column is present.
-- --    -- As an unrelated teacher or a student: raises 'forbidden'.
-- --    select * from public.list_essay_answers_for_grading('<course_uuid>');
-- --
-- -- 4. Re-grade + recompute sanity (as the course teacher):
-- --    -- grade the same essay twice with different scores and confirm
-- --    score_percent moves and graded_at updates; confirm an exam with
-- --    only auto-graded questions plus one essay recomputes the auto
-- --    part identically to submit_exam_attempt (no double counting).
-- =============================================================================
