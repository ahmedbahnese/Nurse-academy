begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'course-resources',
  'course-resources',
  false,
  52428800,
  array['application/pdf','image/jpeg','image/png','image/webp','audio/mpeg','audio/wav','video/mp4','video/webm']
)
on conflict (id) do nothing;

create policy course_resources_upload on storage.objects
for insert to authenticated
with check (
  bucket_id = 'course-resources'
  and name ~ '^course/[0-9a-f-]{36}/[^/]+$'
  and (select private.can_manage_course((storage.foldername(name))[2]::uuid))
);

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
      and c.status = 'published'::public.course_status
      and l.status = 'published'::public.lesson_status
      and (
        (select private.can_manage_course(c.id))
        or exists (
          select 1 from public.course_enrollments e
          where e.course_id = c.id
            and e.student_id = (select auth.uid())
            and e.status = any (array['active'::public.enrollment_status, 'completed'::public.enrollment_status])
        )
      )
  )
);

create policy course_resources_update on storage.objects
for update to authenticated
using (
  bucket_id = 'course-resources'
  and name ~ '^course/[0-9a-f-]{36}/[^/]+$'
  and (select private.can_manage_course((storage.foldername(name))[2]::uuid))
)
with check (
  bucket_id = 'course-resources'
  and name ~ '^course/[0-9a-f-]{36}/[^/]+$'
  and (select private.can_manage_course((storage.foldername(name))[2]::uuid))
);

create policy course_resources_delete on storage.objects
for delete to authenticated
using (
  bucket_id = 'course-resources'
  and name ~ '^course/[0-9a-f-]{36}/[^/]+$'
  and (select private.can_manage_course((storage.foldername(name))[2]::uuid))
);

commit;
