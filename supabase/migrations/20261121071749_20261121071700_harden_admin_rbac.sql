begin;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
alter function public.is_admin() set schema private;
grant usage on schema private to authenticated;
revoke all on function private.is_admin() from public, anon;
grant execute on function private.is_admin() to authenticated;

-- Replace overlapping policies with explicit read and write policies.
drop policy if exists profiles_update_self on public.profiles;
drop policy if exists profiles_admin_update on public.profiles;
create policy profiles_update_self_or_admin
  on public.profiles for update to authenticated
  using (id = (select auth.uid()) or (select private.is_admin()))
  with check (id = (select auth.uid()) or (select private.is_admin()));

drop policy if exists user_roles_admin_manage on public.user_roles;
create policy user_roles_admin_insert
  on public.user_roles for insert to authenticated
  with check ((select private.is_admin()));
create policy user_roles_admin_update
  on public.user_roles for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));
create policy user_roles_admin_delete
  on public.user_roles for delete to authenticated
  using ((select private.is_admin()));

 drop policy if exists courses_read_published on public.courses;
drop policy if exists courses_read_assigned_teacher on public.courses;
drop policy if exists courses_admin_manage on public.courses;
create policy courses_read_public
  on public.courses for select to anon
  using (status = 'published'::public.course_status);
create policy courses_read_authenticated
  on public.courses for select to authenticated
  using (
    status = 'published'::public.course_status
    or (select private.is_admin())
    or exists (
      select 1 from public.course_teachers as assignments
      where assignments.course_id = courses.id
        and assignments.teacher_id = (select auth.uid())
    )
  );
create policy courses_admin_insert
  on public.courses for insert to authenticated
  with check ((select private.is_admin()));
create policy courses_admin_update
  on public.courses for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));
create policy courses_admin_delete
  on public.courses for delete to authenticated
  using ((select private.is_admin()));

drop policy if exists course_teachers_admin_manage on public.course_teachers;
create policy course_teachers_admin_insert
  on public.course_teachers for insert to authenticated
  with check ((select private.is_admin()));
create policy course_teachers_admin_update
  on public.course_teachers for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));
create policy course_teachers_admin_delete
  on public.course_teachers for delete to authenticated
  using ((select private.is_admin()));

create index if not exists user_roles_assigned_by_idx on public.user_roles(assigned_by);
create index if not exists courses_created_by_idx on public.courses(created_by);
create index if not exists course_teachers_assigned_by_idx on public.course_teachers(assigned_by);

commit;
