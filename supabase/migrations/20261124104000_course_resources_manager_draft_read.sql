begin;

drop policy if exists course_resources_read on storage.objects;

create policy course_resources_read on storage.objects
for select to authenticated
using (
  bucket_id = 'course-resources'
  and exists (
    select 1
    from public.lesson_resources r
    join public.course_lessons l on l.id = r.lesson_id
    join public.course_sections s on s.id = l.section_id
    join public.courses c on c.id = s.course_id
    where r.storage_path = name
      and (
        (select private.can_manage_course(c.id))
        or (
          c.status = 'published'::public.course_status
          and l.status = 'published'::public.lesson_status
          and exists (
            select 1 from public.course_enrollments e
            where e.course_id = c.id
              and e.student_id = (select auth.uid())
              and e.status = any (array['active'::public.enrollment_status, 'completed'::public.enrollment_status])
          )
        )
      )
  )
);

commit;
