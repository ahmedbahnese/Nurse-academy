-- =============================================================================
-- Nurse Academy — public instructors directory read path
-- Migration: 20261130110000_list_public_teachers
--
-- STAGE ONLY. Non-destructive and additive: adds ONE read-only SECURITY
-- DEFINER function, touches no table, row, or policy. Safe to re-run
-- (create or replace).
--
-- Problem (batch 3, public site): the instructors directory lists teachers
-- who have published courses, but there is NO public read path for teacher
-- names live: profiles may be read only by the owner or an admin
-- (profiles_read_self_or_admin, 20261121071231) and course_teachers only
-- by the teacher themselves or an admin
-- (course_teachers_read_self_or_admin). An anonymous visitor's direct
-- queries return zero rows, so the directory shows its honest
-- "not available yet" state to visitors even when teachers exist.
--
-- Fix: SECURITY DEFINER list_public_teachers() returns ONLY what a public
-- directory needs — teacher id + display_name + the published courses
-- they teach (id, titles, slug), one row per teacher+course. It NEVER
-- returns emails, phone numbers, or any other profile field, and it only
-- includes teachers of courses whose status is 'published'. Callers
-- (the /instructors page) group the rows per teacher. The function is
-- granted to anon + authenticated; it reads the tables as the function
-- owner (bypassing the self-or-admin RLS), which is exactly the narrow
-- public exposure the directory needs — the same pattern as the live
-- verify_certificate() RPC (public verification data only).
--
-- The /instructors page calls this RPC first and falls back to its
-- direct queries (which work for a signed-in admin) when the RPC does
-- not exist yet (migration not applied) — so the page degrades honestly
-- instead of failing.
--
-- Dependencies: public.profiles (id, display_name), public.courses
-- (id, title_ar, title_en, slug, status), public.course_teachers
-- (course_id, teacher_id) — all exist live (built outside Git; columns
-- confirmed from code usage).
-- =============================================================================

begin;

create or replace function public.list_public_teachers()
returns table (
  teacher_id uuid,
  display_name text,
  course_id uuid,
  course_title_ar text,
  course_title_en text,
  course_slug text
)
language sql
security definer
stable
set search_path = ''
as $$
  select ct.teacher_id,
         p.display_name,
         c.id,
         c.title_ar,
         c.title_en,
         c.slug
  from public.course_teachers ct
  join public.courses c
    on c.id = ct.course_id
   and c.status = 'published'
  join public.profiles p
    on p.id = ct.teacher_id
  where p.display_name is not null
    and btrim(p.display_name) <> ''
  order by p.display_name, c.title_ar;
$$;

revoke all on function public.list_public_teachers() from public, anon;
grant execute on function public.list_public_teachers() to anon, authenticated;

commit;

-- =============================================================================
-- Verification (run after applying):
--
--   -- As anon (no session) this must return one row per teacher +
--   -- published course, with display names and NO email column:
--   select * from public.list_public_teachers();
--   -- expect 0 rows while the live DB has 0 published courses; rows
--   -- appear only once real published courses + teachers exist.
--   -- As a signed-in non-admin the result must be identical (same rows).
-- =============================================================================
