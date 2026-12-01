-- Batch 12 / B1 fix (2026-12-01): multiple-choice grading was
-- ORDER-SENSITIVE. submit_exam_attempt compared the student's `answers`
-- JSONB array to the stored key with plain `=`, and JSONB array equality
-- is order-sensitive — while the key is stored sorted
-- (app/exams/actions.ts sorts it). A student who ticked exactly the
-- right options in a different order failed the question.
--
-- Fix: both sides are normalised to sorted, de-duplicated, trimmed sets
-- before comparing, so grading compares the SET of chosen options.
-- Single answers are compared trimmed. Nothing else in the function
-- changes (same signature, same SECURITY DEFINER, same grants — this
-- CREATE OR REPLACE keeps the existing revokes/grants intact).
-- Additive and reviewable: the previous body lives in
-- 20261126080000_secure_exams_and_certificates.sql.

create or replace function public.submit_exam_attempt(p_attempt_id uuid, p_answers jsonb)
returns table (attempt_id uuid, score_percent numeric, passed boolean, certificate_id uuid)
language plpgsql security definer set search_path = '' as $$
declare
  v_attempt public.exam_attempts;
  v_exam public.exams;
  v_question record;
  v_total numeric := 0;
  v_score numeric := 0;
  v_now timestamptz := now();
  v_expired boolean := false;
  v_passed boolean := false;
  v_certificate_id uuid;
  v_certificate_number text;
  v_all_lessons_complete boolean := false;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into v_attempt from public.exam_attempts where id = p_attempt_id and student_id = auth.uid() for update;
  if not found then raise exception 'attempt_not_found'; end if;
  if v_attempt.status <> 'in_progress' then raise exception 'attempt_not_open'; end if;
  select * into v_exam from public.exams where id = v_attempt.exam_id;
  v_expired := v_exam.duration_minutes is not null and v_now > v_attempt.started_at + make_interval(mins => v_exam.duration_minutes);
  for v_question in select id, question_type, points, answer_key from public.exam_questions where exam_id = v_attempt.exam_id loop
    v_total := v_total + v_question.points;
    if not v_expired and v_question.question_type <> 'essay' then
      if v_question.question_type = 'multiple_choice' then
        -- Set comparison: sorted + de-duplicated + trimmed on both sides,
        -- so the order the student ticked the boxes in cannot fail them.
        -- An unanswered question yields NULL on the student side, and
        -- NULL = anything is NULL (falsy) — no point, as before.
        if (
          select jsonb_agg(x order by x) from (select distinct btrim(v) as x from jsonb_array_elements_text(coalesce(p_answers -> v_question.id::text -> 'answers', '[]'::jsonb)) v) s
        ) = (
          select jsonb_agg(x order by x) from (select distinct btrim(v) as x from jsonb_array_elements_text(coalesce(v_question.answer_key -> 'answers', '[]'::jsonb)) v) s
        ) then v_score := v_score + v_question.points; end if;
      elsif (p_answers -> v_question.id::text ->> 'answer') is not null and btrim(p_answers -> v_question.id::text ->> 'answer') = btrim(v_question.answer_key ->> 'answer') then
        v_score := v_score + v_question.points;
      end if;
    end if;
  end loop;
  if v_total = 0 then raise exception 'exam_has_no_questions'; end if;
  v_score := round((v_score / v_total) * 100, 2);
  v_passed := not v_expired and v_score >= v_exam.pass_percent;
  update public.exam_attempts set answers = coalesce(p_answers, '{}'::jsonb), status = case when v_expired then 'expired' else 'graded' end, score_percent = v_score, submitted_at = v_now, graded_at = v_now where id = v_attempt.id;

  if v_passed then
    select not exists (
      select 1 from public.course_lessons l join public.course_sections s on s.id = l.section_id
      where s.course_id = v_exam.course_id and l.status = 'published'
      and not exists (select 1 from public.learning_progress lp where lp.lesson_id = l.id and lp.student_id = auth.uid() and (lp.completed_at is not null or lp.progress_percent >= 100))
    ) into v_all_lessons_complete;
    if v_all_lessons_complete then
      v_certificate_number := 'NA-' || to_char(v_now, 'YYYY') || '-' || upper(substr(md5(random()::text || v_now::text), 1, 10));
      insert into public.certificates (certificate_number, student_id, course_id, metadata)
      values (v_certificate_number, auth.uid(), v_exam.course_id, jsonb_build_object('issued_by', 'exam_completion', 'exam_id', v_exam.id, 'score_percent', v_score))
      on conflict (student_id, course_id) do update set metadata = excluded.metadata
      returning id into v_certificate_id;
    end if;
  end if;
  return query select v_attempt.id, v_score, v_passed, v_certificate_id;
end;
$$;
