-- =============================================================================
-- Nurse Academy — platform module toggles (super-admin config)
-- Migration: 20261130050000_platform_modules
--
-- STAGE ONLY. Non-destructive and additive: creates one new table,
-- seeds only the ten known module keys as enabled=true config defaults,
-- and touches no existing table, row, or policy. Safe to re-run
-- (create table / insert / policy creation are all existence-guarded).
--
-- What this adds:
--   * public.platform_modules (key text PK, enabled boolean, updated_at)
--     — the persisted on/off config for each platform module. The keys
--     below are the modules that exist in the codebase today; "messages"
--     has no UI or table yet and is seeded enabled as a config default
--     only, like the rest.
--   * Admin-only RLS: only admins (private.is_admin(), defined in
--     20261121071231 and moved to the private schema by 20261121071749)
--     can read or change rows. No anon/authenticated read for non-admins,
--     no public policy.
--     CORRECTED 2026-11-30 (batch 3): an earlier revision referenced
--     public.is_admin() here — that function no longer exists (moved to
--     the private schema), so the policies below use private.is_admin().
--
-- What this does NOT do (deliberate, follow-up work):
--   * Nothing in the app reads platform_modules yet, so toggling a module
--     off stores the config but does not hide that module from any UI
--     today. Enforcement (each module page / nav reading its key and
--     showing an honest "disabled by admin" state) is a separate step.
--   * updated_at is set explicitly by the toggle server action
--     (togglePlatformModuleAction) — no trigger is attached, so this file
--     does not depend on public.set_updated_at() existing live.
-- =============================================================================

begin;

create table if not exists public.platform_modules (
  key text primary key,
  enabled boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.platform_modules enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'platform_modules'
      and policyname = 'platform_modules_admin_read'
  ) then
    create policy platform_modules_admin_read
      on public.platform_modules
      for select
      to authenticated
      using ((select private.is_admin()));
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'platform_modules'
      and policyname = 'platform_modules_admin_manage'
  ) then
    create policy platform_modules_admin_manage
      on public.platform_modules
      for all
      to authenticated
      using ((select private.is_admin()))
      with check ((select private.is_admin()));
  end if;
end $$;

-- Seed ONLY the known module keys, all enabled. Existing rows are never
-- overwritten (on conflict do nothing), so an admin's earlier toggle
-- survives a re-run of this migration.
insert into public.platform_modules (key, enabled) values
  ('courses', true),
  ('exams', true),
  ('assignments', true),
  ('certificates', true),
  ('opportunities', true),
  ('cms', true),
  ('media', true),
  ('messages', true),
  ('notifications', true),
  ('nurse_ai', true)
on conflict (key) do nothing;

commit;

-- Verification (run as an admin after applying):
--   select key, enabled from public.platform_modules order by key;
--     -- expect exactly the 10 keys above, all enabled=true on first apply.
--   select schemaname, tablename, policyname
--     from pg_policies
--     where tablename = 'platform_modules';
--     -- expect platform_modules_admin_read + platform_modules_admin_manage.
--   -- As a non-admin authenticated user, this must return 0 rows:
--   --   select count(*) from public.platform_modules;
