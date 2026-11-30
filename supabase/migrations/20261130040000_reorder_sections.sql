-- =============================================================================
-- Nurse Academy — atomic course-section reorder
-- Migration: 20261130040000_reorder_sections
--
-- STAGE ONLY. Non-destructive: no tables dropped, no rows deleted, no data
-- rewritten, no previously-applied migration replayed. Safe to re-run
-- (`create or replace` function, `revoke`/`grant` are idempotent).
--
-- Adds public.reorder_course_sections(p_course_id uuid, p_section_ids uuid[]):
-- reorders every section of one course in a SINGLE UPDATE statement, so a
-- failure anywhere rolls the whole reorder back. The existing lesson
-- reorder (reorderCourseLessonsAction) is sequential loose updates and is
-- deliberately left untouched.
--
-- Shape note: course_sections was built live outside Git, so the only
-- columns used here are the ones confirmed by code grep across app/ +
-- components/: id, course_id, title_ar, title_en, position (0-based,
-- ascending). No order_index column exists in code usage.
--
-- Gate: the caller must satisfy private.can_manage_course(p_course_id)
-- (admin, assigned teacher, academy manager, or content_manager staff —
-- same gate as the storage upload policy in
-- 20261124103000_private_course_resources_storage.sql). The function is
-- SECURITY DEFINER with set search_path = '' (same pattern as
-- grade_assignment_submission / notify_user in
-- 20261130010000_fix_grade_tampering_and_notifications.sql) and is granted
-- to authenticated only.
-- =============================================================================

begin;

create or replace function public.reorder_course_sections(
  p_course_id uuid,
  p_section_ids uuid[]
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  if p_course_id is null then
    raise exception 'course_not_found';
  end if;
  if p_section_ids is null or cardinality(p_section_ids) = 0 then
    raise exception 'invalid_order';
  end if;
  if (select count(*) from unnest(p_section_ids) as u(id) where u.id is null) > 0 then
    raise exception 'invalid_order';
  end if;
  if (select count(distinct id) from unnest(p_section_ids) as u(id)) <> cardinality(p_section_ids) then
    raise exception 'invalid_order';
  end if;
  if not (select private.can_manage_course(p_course_id)) then
    raise exception 'forbidden';
  end if;

  -- The submitted ids must be exactly the course's sections: same count
  -- and every submitted id must belong to this course. Checked BEFORE any
  -- write, so a bad payload changes nothing.
  select count(*) into v_count from public.course_sections where course_id = p_course_id;
  if v_count <> cardinality(p_section_ids) then
    raise exception 'invalid_order';
  end if;
  if exists (
    select 1 from unnest(p_section_ids) as u(id)
    where not exists (
      select 1 from public.course_sections s
      where s.id = u.id and s.course_id = p_course_id
    )
  ) then
    raise exception 'invalid_order';
  end if;

  -- Atomic reorder: one statement assigns position 0..n-1 in the submitted
  -- order (position is 0-based in code: createSectionAction uses last + 1
  -- starting from 0). The function body runs in a single transaction, so a
  -- failure here rolls every position back.
  update public.course_sections s
  set position = u.ord - 1
  from unnest(p_section_ids) with ordinality as u(id, ord)
  where s.id = u.id;

  return v_count;
end;
$$;

revoke all on function public.reorder_course_sections(uuid, uuid[]) from public;
grant execute on function public.reorder_course_sections(uuid, uuid[]) to authenticated;

commit;

-- Verification queries (run manually after applying; do not run as part of
-- the migration):
--   -- function exists, SECURITY DEFINER, empty search_path, authenticated only:
--   select p.proname, p.prosecdef, p.proconfig from pg_proc p
--     join pg_namespace n on n.oid = p.pronamespace
--     where n.nspname = 'public' and p.proname = 'reorder_course_sections';
--   select grantee, privilege_type from information_schema.routine_privileges
--     where routine_name = 'reorder_course_sections';
--   -- behaviour (needs a real course + its sections, as a manager):
--   -- select public.reorder_course_sections('<course_id>',
--   --   array['<section_id_2>', '<section_id_1>']::uuid[]);
--   -- select id, position from public.course_sections
--   --   where course_id = '<course_id>' order by position;
--   -- a non-manager / wrong-course call must raise 'forbidden' /
--   -- 'invalid_order' and leave positions unchanged.
