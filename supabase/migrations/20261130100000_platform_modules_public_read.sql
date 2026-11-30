-- =============================================================================
-- Nurse Academy — public read of platform module toggles
-- Migration: 20261130100000_platform_modules_public_read
--
-- STAGE ONLY. Non-destructive and additive: adds ONE read-only policy +
-- two idempotent SELECT grants, touches no row and no existing policy.
-- Safe to re-run (policy creation is existence-guarded).
--
-- Why this is needed (batch 3, module-toggle enforcement): the middleware
-- guard and the root layout read public.platform_modules to decide which
-- modules are disabled. Migration 20261130050000 made that table
-- admin-only (platform_modules_admin_read uses private.is_admin()), so an
-- anonymous REST read (middleware) or a non-admin server read (layout)
-- returns ZERO rows — and both readers must fail open (all enabled) on an
-- unreadable table. Until this file lands, toggling a module off has NO
-- visible effect for visitors or non-admins: the enforcement code is
-- correct and ready, but the policy gate is missing.
--
-- Why public read is safe here: the table holds ONLY (key, enabled,
-- updated_at) — ten well-known module keys and a boolean. There is no
-- user data, no secret, nothing per-user. Reading it reveals only which
-- modules the admin has switched off, which is exactly what the disabled
-- state shows the visitor anyway. Writes stay admin-only via
-- platform_modules_admin_manage (unchanged).
--
-- Grants: the blanket grant in 20261124101500:217 predates this table
-- (created by 20261130050000), so SELECT must be granted explicitly to
-- anon (middleware REST read) and authenticated (layout server read).
--
-- Apply order: AFTER 20261130050000 (the table must exist). The DO block
-- also guards on pg_tables, so applying it early is a silent skip, not
-- an error — re-run after 20261130050000 if that happens.
-- =============================================================================

begin;

do $$
begin
  if exists (select 1 from pg_tables where schemaname = 'public' and tablename = 'platform_modules') then
    if not exists (
      select 1 from pg_policies
      where schemaname = 'public'
        and tablename = 'platform_modules'
        and policyname = 'platform_modules_public_read'
    ) then
      create policy platform_modules_public_read
        on public.platform_modules
        for select
        to anon, authenticated
        using (true);
    end if;
  end if;
end $$;

grant select on public.platform_modules to anon, authenticated;

commit;

-- =============================================================================
-- Verification (run after applying):
--
--   select policyname, cmd, roles from pg_policies
--     where schemaname = 'public' and tablename = 'platform_modules'
--     order by policyname;
--   -- expect: platform_modules_admin_read (SELECT, authenticated),
--   --         platform_modules_admin_manage (ALL, authenticated),
--   --         platform_modules_public_read (SELECT, anon + authenticated).
--
--   -- As anon (no session) this must now return the 10 seeded rows:
--   --   select key, enabled from public.platform_modules order by key;
--
--   -- Writes must still be admin-only: as a non-admin, this must fail:
--   --   update public.platform_modules set enabled = false where key = 'courses';
-- =============================================================================
