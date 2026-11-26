begin;

-- Keep answer keys out of direct student reads. Managers use the secured RPC below.
drop policy if exists exam_questions_public_read on public.exam_questions;
revoke select (answer_key) on public.exam_questions from authenticated;

create or replace function public.start_exam(p_exam_id uuid)
returns table (attempt_id uuid, attempt_number integer, expires_at timestamptz, course_id uuid)
language plpgsql security definer set search_path = '' as $$
declare
  v_exam public.exams;
  v_attempt public.exam_attempts;
  v_next integer;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into v_exam from public.exams e
  where e.id = p_exam_id and e.status = 'published'
    and exists (select 1 from public.courses c where c.id = e.course_id and c.status = 'published');
  if not found then raise exception 'exam_unavailable'; end if;
  if not exists (select 1 from public.course_enrollments ce where ce.course_id = v_exam.course_id and ce.student_id = auth.uid() and ce.status in ('active','completed')) then raise exception 'enrollment_required'; end if;
  select coalesce(max(ea.attempt_number), 0) + 1 into v_next from public.exam_attempts ea where ea.exam_id = p_exam_id and ea.student_id = auth.uid();
  if v_next > v_exam.max_attempts then raise exception 'attempt_limit_reached'; end if;
  insert into public.exam_attempts (exam_id, student_id, attempt_number, status)
  values (p_exam_id, auth.uid(), v_next, 'in_progress') returning * into v_attempt;
  return query select v_attempt.id, v_attempt.attempt_number,
    case when v_exam.duration_minutes is null then null else v_attempt.started_at + make_interval(mins => v_exam.duration_minutes) end,
    v_exam.course_id;
end;
$$;

create or replace function public.get_exam_questions(p_attempt_id uuid)
returns table (id uuid, question_type text, prompt_ar text, prompt_en text, points numeric, question_position integer)
language sql security definer set search_path = '' as $$
  select q.id, q.question_type, q.prompt_ar, q.prompt_en, q.points, q.position
  from public.exam_questions q
  join public.exam_attempts a on a.exam_id = q.exam_id
  where a.id = p_attempt_id and a.student_id = auth.uid() and a.status = 'in_progress'
  order by q.position;
$$;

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
        if (p_answers -> v_question.id::text -> 'answers') = (v_question.answer_key -> 'answers') then v_score := v_score + v_question.points; end if;
      elsif (p_answers -> v_question.id::text ->> 'answer') is not null and (p_answers -> v_question.id::text ->> 'answer') = (v_question.answer_key ->> 'answer') then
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

revoke all on function public.start_exam(uuid) from public, anon;
revoke all on function public.get_exam_questions(uuid) from public, anon;
revoke all on function public.submit_exam_attempt(uuid, jsonb) from public, anon;
grant execute on function public.start_exam(uuid) to authenticated;
grant execute on function public.get_exam_questions(uuid) to authenticated;
grant execute on function public.submit_exam_attempt(uuid, jsonb) to authenticated;

create policy exam_questions_student_safe_read on public.exam_questions for select to authenticated
  using (exists (select 1 from public.exams e join public.course_enrollments ce on ce.course_id = e.course_id where e.id = exam_id and e.status = 'published' and ce.student_id = auth.uid() and ce.status in ('active','completed')));

commit;
