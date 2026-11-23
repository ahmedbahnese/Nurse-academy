-- Keep a student's updated progress tied to their own eligible enrollment.
alter policy learning_progress_update
  on public.learning_progress
  with check (
    (select private.is_admin())
    or (
      student_id = (select auth.uid())
      and exists (
        select 1
        from public.course_lessons as l
        join public.course_sections as s on s.id = l.section_id
        join public.courses as c on c.id = s.course_id
        join public.course_enrollments as e on e.course_id = s.course_id
        where l.id = learning_progress.lesson_id
          and l.status = 'published'::public.lesson_status
          and c.status = 'published'::public.course_status
          and e.student_id = (select auth.uid())
          and e.status = any (
            array[
              'active'::public.enrollment_status,
              'completed'::public.enrollment_status
            ]
          )
      )
    )
  );
