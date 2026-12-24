-- site_settings (Website CMS, Batch 19) — created live 2026-12-19 in a
-- Supabase sitting; this migration records it in version control (audit
-- 2026-12-24 H8). Idempotent: safe on the live DB and on a fresh one.
create table if not exists public.site_settings (
  id text primary key check (id in ('draft', 'published')),
  data jsonb not null default '{}'::jsonb,
  updated_by uuid,
  updated_at timestamptz not null default now()
);
alter table public.site_settings enable row level security;
drop policy if exists site_settings_public_read on public.site_settings;
create policy site_settings_public_read on public.site_settings
  for select to anon, authenticated using (id = 'published');
drop policy if exists site_settings_admin_all on public.site_settings;
create policy site_settings_admin_all on public.site_settings
  for all to authenticated
  using (private.is_admin()) with check (private.is_admin());
insert into public.site_settings (id) values ('draft'), ('published')
  on conflict (id) do nothing;
