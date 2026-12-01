-- =============================================================================
-- Nurse Academy — grant EXECUTE on private.is_admin() to anon
-- Migration: 20261201090000_grant_is_admin_to_anon
-- Batch 9: course content must be visible BEFORE enrollment.
--
-- STAGE ONLY. Non-destructive and additive: one GRANT, touches no row and
-- no policy. Safe to re-run (GRANT is idempotent).
--
-- Why this is needed: course_sections_public_read (SELECT to anon and
-- authenticated) reads "published course OR is_admin" — it calls
-- private.is_admin() in its OR branch. The 2026-11-21 hardening
-- migration (20261121071749) revoked EXECUTE on private.is_admin() from
-- anon, so every anonymous read of course_sections — and, through the
-- join in its qual, of course_lessons — fails with 42501 "permission
-- denied for function is_admin" instead of returning the published rows.
-- The catalog still worked only because courses_read_public never calls
-- is_admin(). Authenticated users are unaffected (they hold EXECUTE).
--
-- Why the grant is safe: for anon, auth.uid() is NULL, so is_admin()
-- is always false — the policy's result for visitors is unchanged
-- (published-course sections visible, draft-course sections hidden).
-- The function returns only a boolean about the caller's own roles and
-- exposes no data. can_manage_course() stays revoked for anon: no
-- anon-facing policy calls it, so the hardening there is left intact.
-- =============================================================================

begin;

grant execute on function private.is_admin() to anon;

commit;

-- =============================================================================
-- Verification (run after applying, as anon via the API or REST):
--
--   -- must now return the 16 sections of the published Phase 3 course:
--   select id, title_ar from public.course_sections
--     where course_id = 'ceec69e7-9297-5dde-9842-304e8750a5ca'
--     order by position;
--
--   -- and the 16 published lessons:
--   select slug, title_ar from public.course_lessons
--     where status = 'published' order by position limit 5;
--
--   -- admin reads are unchanged: as an admin the same queries still
--   -- return draft-course sections too (via the manager policies).
-- =============================================================================
