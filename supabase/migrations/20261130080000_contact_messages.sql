-- =============================================================================
-- Nurse Academy — contact form storage (public site)
-- Migration: 20261130080000_contact_messages
--
-- STAGE ONLY. Non-destructive and additive: creates one new table and
-- touches no existing table, row, or policy. Safe to re-run (create
-- table / policy creation / grants are all existence-guarded).
--
-- What this adds:
--   * public.contact_messages (id, name, email, subject, message,
--     status, created_at) — rows written ONLY by the public contact form
--     (app/contact/actions.ts). Nothing else in the app reads or writes
--     this table yet; an admin inbox UI is a follow-up.
--   * RLS: anon + authenticated may INSERT only, and only rows that pass
--     the length checks below (name 2-100 chars, email contains "@" and
--     is <= 254 chars, subject <= 200 chars, message 10-5000 chars).
--     There is NO update/delete policy for anon or for non-admin
--     authenticated users, so a visitor can never read, change, or
--     delete anyone's message — including their own — through the API.
--   * Admin-only read/manage: SELECT and status changes (UPDATE/DELETE)
--     are gated by private.is_admin(). NOTE the schema: is_admin() was
--     created as public.is_admin() in 20261121071231:51 and MOVED to the
--     private schema by 20261121071749:5 ("alter function
--     public.is_admin() set schema private"). Do NOT write
--     public.is_admin() here — it no longer exists. (Batch 2 migration
--     20261130050000 still references public.is_admin(); that reference
--     is broken live and needs correcting before that file is applied.)
--
-- What this does NOT do:
--   * No email is sent. The form stores the message only; replying to a
--     sender happens outside the platform (the stored email address is
--     the reply address). No notification is produced.
--   * No public read: messages never appear on any public page.
-- =============================================================================

begin;

create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  subject text not null default '',
  message text not null,
  status text not null default 'new' check (status in ('new', 'read', 'archived')),
  created_at timestamptz not null default now()
);

alter table public.contact_messages enable row level security;

-- Explicit grants: the blanket grant in 20261124101500 predates this
-- table, so nothing can touch it until these are applied. (Revoke first:
-- a later REVOKE ALL would also remove the INSERT grant below.)
revoke all on table public.contact_messages from anon, authenticated;
grant insert on table public.contact_messages to anon, authenticated;
grant select, update, delete on table public.contact_messages to authenticated;

do $$
begin
  -- Visitors (anon) and signed-in users may INSERT only, with length
  -- checks enforced by the policy itself (the server action validates
  -- the same limits first; the policy is the backstop).
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'contact_messages'
      and policyname = 'contact_messages_public_insert'
  ) then
    create policy contact_messages_public_insert
      on public.contact_messages
      for insert
      to anon, authenticated
      with check (
        char_length(name) between 2 and 100
        and char_length(email) between 3 and 254
        and position('@' in email) > 1
        and char_length(subject) <= 200
        and char_length(message) between 10 and 5000
      );
  end if;

  -- Admins only may read messages.
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'contact_messages'
      and policyname = 'contact_messages_admin_read'
  ) then
    create policy contact_messages_admin_read
      on public.contact_messages
      for select
      to authenticated
      using ((select private.is_admin()));
  end if;

  -- Admins only may change a message's status (new -> read -> archived)
  -- or delete it. No anon UPDATE/DELETE policy exists at all.
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'contact_messages'
      and policyname = 'contact_messages_admin_manage'
  ) then
    create policy contact_messages_admin_manage
      on public.contact_messages
      for update
      to authenticated
      using ((select private.is_admin()))
      with check ((select private.is_admin()));
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'contact_messages'
      and policyname = 'contact_messages_admin_delete'
  ) then
    create policy contact_messages_admin_delete
      on public.contact_messages
      for delete
      to authenticated
      using ((select private.is_admin()));
  end if;
end $$;

commit;

-- Verification (run after applying):
--   select schemaname, tablename, policyname
--     from pg_policies
--     where tablename = 'contact_messages';
--     -- expect contact_messages_public_insert (insert, anon+authenticated),
--     -- contact_messages_admin_read (select), contact_messages_admin_manage
--     -- (update), contact_messages_admin_delete (delete). No policy may
--     -- grant select/update/delete to anon.
--   -- As anon, this INSERT must succeed (lengths inside the limits):
--   --   insert into public.contact_messages (name, email, subject, message)
--   --   values ('Test Visitor', 'visitor@example.com', 'Test', 'A test message of sufficient length.');
--   -- As anon, this SELECT must return 0 rows (no anon select policy):
--   --   select count(*) from public.contact_messages;
--   -- As anon, this INSERT must FAIL (message shorter than 10 chars):
--   --   insert into public.contact_messages (name, email, message)
--   --   values ('Test Visitor', 'visitor@example.com', 'short');
--   -- As anon, this INSERT must FAIL (message longer than 5000 chars):
--   --   insert into public.contact_messages (name, email, message)
--   --   values ('Test Visitor', 'visitor@example.com', repeat('x', 5001));
--   -- Clean up the test row as an admin afterwards:
--   --   delete from public.contact_messages where email = 'visitor@example.com';
