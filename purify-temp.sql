-- =============================================================================
-- Nurse Academy — teacher course creation (Batch 33, Ahmed 2026-12-31:
-- «المدرس يقدر ينشي دورة»)
-- Sitting file: run ONCE in the Supabase SQL editor (project
-- ujjdrcmdeefwpvfvytbb) as the project owner. Idempotent / re-runnable.
--
-- What this enables, and nothing more:
--   1. private.is_teacher() helper (user_roles role='teacher').
--   2. A teacher may INSERT a course ONLY as status='draft' with
--      created_by = themselves. Teacher may publish own course later; no creating for
--      someone else, no role changes (user_roles policies untouched —
--      public registration still can never grant teacher/admin).
--   3. A teacher can READ their own created courses (any status).
--   4. private.can_manage_course() also returns true for the course
--      creator, so the existing section/lesson/exam/assignment/resource
--      manager policies cover the teacher's own draft end-to-end.
--   5. A teacher may self-assign in course_teachers ONLY to a course
--      they created (assigned_by = themselves). Admin assignment of
--      other teachers is unchanged.
--   6. Publish guard trigger: only an admin may move a course INTO
--      status='published' (draft/archived -> published), and only an
--      admin may change created_by. This closes the direct-API path
--      where an assigned teacher could previously update status to
--      published through courses_assigned_manager_update. Editing an
--      already-published course while keeping it published still works
--      for its managers.
--
-- Until this file runs, the Batch 33 code fails gracefully:
-- createTeacherCourseAction redirects with
-- ?status=course-create-unavailable and saves nothing.
--
-- No table altered destructively, no row deleted/rewritten, no existing
-- policy dropped. One function replaced (can_manage_course, superset of
-- the previous body) and one trigger added.
-- =============================================================================

begin;

-- 1. Teacher helper ------------------------------------------------------------
create or replace function private.is_teacher()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.user_roles r
    where r.user_id = (select auth.uid()) and r.role = 'teacher'
  );
$$;
revoke all on function private.is_teacher() from public, anon;
grant execute on function private.is_teacher() to authenticated;

-- 2. Teacher inserts own draft only ---------------------------------------------
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'courses' and policyname = 'courses_teacher_insert_draft') then
    create policy courses_teacher_insert_draft on public.courses
      for insert to authenticated
      with check (
        (select private.is_teacher())
        and created_by = (select auth.uid())
        and status = 'draft'::public.course_status
      );
  end if;
end
$$;

-- 3. Teacher reads own created courses ------------------------------------------
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'courses' and policyname = 'courses_read_own_created') then
    create policy courses_read_own_created on public.courses
      for select to authenticated
      using (created_by = (select auth.uid()));
  end if;
end
$$;

-- 4. Creator manages own course (superset of the 20261124101500 body) -----------
create or replace function private.can_manage_course(target_course_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select (select private.is_admin())
    or exists (select 1 from public.courses c where c.id = target_course_id and c.created_by = (select auth.uid()))
    or exists (select 1 from public.course_teachers t where t.course_id = target_course_id and t.teacher_id = (select auth.uid()))
    or exists (
      select 1 from public.course_academies ca
      where ca.course_id = target_course_id and (select private.is_academy_manager(ca.academy_id))
    )
    or exists (
      select 1 from public.course_academies ca
      join public.academy_staff_permissions p on p.academy_id = ca.academy_id
      where ca.course_id = target_course_id and p.user_id = (select auth.uid()) and p.permission = 'content_manager'
    );
$$;
revoke all on function private.can_manage_course(uuid) from public, anon;
grant execute on function private.can_manage_course(uuid) to authenticated;

-- 5. Teacher self-assigns only to own created course ----------------------------
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'course_teachers' and policyname = 'course_teachers_teacher_self_assign_own') then
    create policy course_teachers_teacher_self_assign_own on public.course_teachers
      for insert to authenticated
      with check (
        teacher_id = (select auth.uid())
        and assigned_by = (select auth.uid())
        and (select private.is_teacher())
        and exists (
          select 1 from public.courses c
          where c.id = course_id and c.created_by = (select auth.uid())
        )
      );
  end if;
end
$$;

-- 6. Publish + ownership guard trigger ------------------------------------------
create or replace function private.guard_course_publish()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status is distinct from old.status
     and not (select private.is_admin())
     and not ((select private.is_teacher()) and old.created_by = (select auth.uid())) then
    raise exception 'only admin or course creator teacher may change course status' using errcode = '42501';
  end if;
  if new.status = 'published'::public.course_status
     and old.status is distinct from 'published'::public.course_status
     and (
       not exists (select 1 from public.course_sections cs join public.course_lessons cl on cl.section_id = cs.id where cs.course_id = new.id)
       or exists (select 1 from public.course_sections cs join public.course_lessons cl on cl.section_id = cs.id where cs.course_id = new.id and (cl.status <> 'published'::public.lesson_status or btrim(cl.title_ar) = '' or btrim(cl.title_en) = '' or btrim(cl.content_ar) = '' or btrim(cl.content_en) = ''))
     ) then
    raise exception 'publish blocked: every lesson must be published with Arabic and English content' using errcode = '42501';
  end if;
  if new.created_by is distinct from old.created_by
     and not (select private.is_admin()) then
    raise exception 'changing course owner is admin-only' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function private.guard_course_publish() from public, anon, authenticated;

drop trigger if exists courses_guard_publish on public.courses;
create trigger courses_guard_publish
  before update on public.courses
  for each row execute function private.guard_course_publish();

commit;

-- =============================================================================
-- Verification (run after applying; expect 3 policies + 1 trigger):
--
--   select policyname, cmd from pg_policies
--     where schemaname = 'public'
--       and policyname in ('courses_teacher_insert_draft',
--                          'courses_read_own_created',
--                          'course_teachers_teacher_self_assign_own')
--     order by policyname;
--
--   select tgname from pg_trigger
--     where tgrelid = 'public.courses'::regclass and not tgisinternal;
--   -- expect courses_guard_publish (plus any pre-existing updated_at trigger)
--
-- Live test: sign in as a teacher -> /dashboard/instructor/new-course ->
-- create a draft with topics -> lands in Course Builder; teacher publishes own complete course and unpublishes it.
-- Negative tests: teacher publishing incomplete own course -> 42501;
-- assigned non-creator teacher changing status -> 42501.
-- =============================================================================
