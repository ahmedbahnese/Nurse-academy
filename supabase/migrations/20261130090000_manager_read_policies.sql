-- =============================================================================
-- Nurse Academy — teacher analytics: manager-read access to enrollments +
-- lesson progress
-- Migration: 20261130090000_manager_read_policies
--
-- STAGE ONLY. Non-destructive and additive: adds two SELECT-only RLS
-- policies and two idempotent SELECT grants. No table altered, no row
-- deleted or rewritten, no existing policy dropped or changed. Safe to
-- re-run (every CREATE POLICY is guarded on pg_policies; the whole file
-- is a single transaction).
--
-- Problem (batch 2 report §9): the teacher-analytics loader could compute
-- exam pass rates and the grading queue, but NOT enrollments per course or
-- lesson-completion rates — reads on public.course_enrollments and
-- public.learning_progress were restricted to the student themselves or an
-- admin (live pg_policies check, 2026-11-23; zero manager-read policies in
-- any repo migration). A teacher query returned RLS-filtered rows, so the
-- UI showed an honest "not available" card instead of filtered zeros.
--
-- CHOICE — manager-read policies (NOT a SECURITY DEFINER analytics RPC),
-- and why:
--   * The exact USING expressions already exist, proven, in the repo
--     migrations — no new SQL idiom is invented here:
--       - course_enrollments: `exists (select 1 from public.courses c
--         where c.id = course_id and (select private.can_manage_course
--         (c.id)))` — the same shape as exams_manager_manage /
--         assignments_manager_manage (20261124101500:242,257), which gate
--         on a course_id column directly.
--       - learning_progress: `exists (select 1 from public.course_lessons
--         l join public.course_sections s on s.id = l.section_id where
--         l.id = lesson_id and (select private.can_manage_course
--         (s.course_id)))` — character-for-character the USING clause of
--         lesson_resources_manager_manage (20261124101500:288-289), and
--         the same join the student-progress guard already uses
--         (20261123050827:10-11).
--   * The columns the join needs are confirmed from Git, not assumed:
--     course_sections.course_id and course_lessons.section_id
--     (20261124101500:282-289; 20261123050827). learning_progress has NO
--     course_id — the join above is the only correct path, and it is the
--     one the loader in lib/instructor-analytics.ts uses (via stepwise
--     queries, so it never depends on PostgREST embedding / FK detection).
--   * Policies keep the least-privilege shape the rest of the file uses:
--     SELECT only, to authenticated, gated by private.can_manage_course()
--     (admin or an assigned teacher of that course — 20261124101500:201).
--     They match the existing exam_attempts_manager_read /
--     submissions_manager_read policies in the same migration, so the
--     teacher session keeps querying through PostgREST exactly like the
--     existing analytics code — no RPC plumbing, no extra server layer.
--   * A SECURITY DEFINER RPC would bypass RLS, return only pre-shaped
--     aggregates, and hide the per-row data the loader needs for
--     per-student completion math (completed = completed_at IS NOT NULL
--     OR progress_percent >= 100, per lesson, per student). Policies give
--     the loader the rows and let the app aggregate honestly; the RPC
--     would also be a second, parallel read path to audit.
--   * What the policies do NOT grant: no INSERT / UPDATE / DELETE for
--     managers on either table (a manager still cannot write enrollment
--     or progress rows through the API — the grade-tampering posture from
--     20261130010000 is preserved), and no profile data: the loader never
--     selects profiles, so drill-downs show counts only, never student
--     names or emails (profiles are self-or-admin only).
--
-- Dependencies (all already exist):
--   - private.can_manage_course(uuid) — 20261124101500:201, granted to
--     authenticated (20261124101500:294).
--   - public.course_enrollments / public.learning_progress — built live
--     outside Git (no CREATE TABLE in any repo migration; see the audit
--     drift note). Their columns are confirmed from code usage + the live
--     checks of 2026-11-30: course_enrollments (course_id, student_id,
--     status active/completed/withdrawn, enrolled_at, completed_at) and
--     learning_progress (lesson_id, student_id, progress_percent,
--     completed_at, last_viewed_at, updated_at).
--   - RLS is already enabled on both tables live (2026-11-23 audit lists
--     both among the 14 RLS-enabled tables); the `alter table ... enable
--     row level security` statements below are no-ops live and only matter
--     for a fresh database after the reconciliation migration creates the
--     tables.
--
-- Fresh-from-Git caveat: in a database built from Git migrations only,
-- neither table exists, so the policy creation is skipped (pg_tables
-- guard inside each DO block) instead of failing the migration. The
-- policies must be applied (or the migration re-run) after the
-- reconciliation migration creates the tables.
--
-- Grants: the blanket grant in 20261124101500:217 predates both tables
-- (they were created live after it), so the SELECT grant for
-- `authenticated` is stated explicitly here. It is idempotent, and the
-- live INSERT grant on course_enrollments (verified 2026-11-30) is
-- untouched.
--
-- Apply order: independent of the other staged 20261130xxxx migrations,
-- but teacher analytics shows real enrollment/completion numbers only
-- AFTER this file is applied. Until then the loader queries return
-- RLS-filtered (empty) rows — not an error — so a zero before this lands
-- must not be read as "no enrollments". The live DB currently holds 0
-- enrollments in any case, so the first live check can only confirm "no
-- error + policies exist", not non-zero counts.
-- =============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1. Grants (idempotent): managers query through the teacher session, so
--    `authenticated` needs SELECT on both tables. The blanket grant from
--    20261124101500 predates these tables and may not cover them.
-- ---------------------------------------------------------------------------
grant select on public.course_enrollments to authenticated;
grant select on public.learning_progress to authenticated;

-- ---------------------------------------------------------------------------
-- 2. course_enrollments_manager_read — a manager sees the enrollment rows
--    of the courses they manage (same gate shape as exams_manager_manage).
--    SELECT only: managers cannot create / change / delete enrollments.
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_tables where schemaname = 'public' and tablename = 'course_enrollments') then
    alter table public.course_enrollments enable row level security;
    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'course_enrollments' and policyname = 'course_enrollments_manager_read') then
      create policy course_enrollments_manager_read on public.course_enrollments
        for select to authenticated
        using (exists (select 1 from public.courses c where c.id = course_id and (select private.can_manage_course(c.id))));
    end if;
  end if;
end
$$;

-- ---------------------------------------------------------------------------
-- 3. learning_progress_manager_read — a manager sees the progress rows of
--    lessons in the courses they manage. The join is the proven one from
--    lesson_resources_manager_manage (20261124101500:288-289):
--    learning_progress.lesson_id -> course_lessons.id,
--    course_lessons.section_id -> course_sections.id,
--    course_sections.course_id -> the managed course.
--    SELECT only: managers cannot write progress rows through the API.
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_tables where schemaname = 'public' and tablename = 'learning_progress') then
    alter table public.learning_progress enable row level security;
    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'learning_progress' and policyname = 'learning_progress_manager_read') then
      create policy learning_progress_manager_read on public.learning_progress
        for select to authenticated
        using (exists (select 1 from public.course_lessons l join public.course_sections s on s.id = l.section_id where l.id = lesson_id and (select private.can_manage_course(s.course_id))));
    end if;
  end if;
end
$$;

commit;

-- =============================================================================
-- Verification (run after applying; both rows must exist):
--
--   select policyname, cmd, roles from pg_policies
--     where schemaname = 'public'
--       and tablename in ('course_enrollments', 'learning_progress')
--       and policyname like '%_manager_read'
--     order by tablename;
--
--   -- expected: course_enrollments_manager_read (SELECT, authenticated)
--   --           learning_progress_manager_read (SELECT, authenticated)
--
--   select grantee, privilege_type from information_schema.role_table_grants
--     where table_schema = 'public'
--       and table_name in ('course_enrollments', 'learning_progress')
--       and grantee = 'authenticated' and privilege_type = 'SELECT';
--
-- Live test (needs a real teacher account + a real enrollment; the live DB
-- currently has 0 enrollments, so this only becomes observable once real
-- data exists): as a teacher assigned to course X, open /dashboard and
-- check the "Enrollments & completion" card shows the course's real
-- enrolled-student count and completion rate — never 0 for a course that
-- has enrollments, and never any student name or email in the drill-down.
-- As a teacher NOT assigned to course X, the same queries must return no
-- rows for X (spot-check via the Supabase SQL editor with that user's JWT
-- or via the dashboard of a second teacher account).
-- =============================================================================
