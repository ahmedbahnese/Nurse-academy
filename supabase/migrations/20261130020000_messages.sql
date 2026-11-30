-- =============================================================================
-- Nurse Academy — internal messages (direct messages between users)
-- Migration: 20261130020000_messages
--
-- STAGE ONLY. Additive and non-destructive: creates three NEW tables only
-- (conversations, conversation_participants, messages). No existing table
-- is altered, no rows are deleted, no data is rewritten. Safe to re-run
-- (CREATE TABLE IF NOT EXISTS, policies guarded on pg_policies, trigger
-- dropped before re-creation).
--
-- Scope model (enforced in TWO layers):
--   1. Database (this file): RLS lets a user see ONLY conversations they
--      participate in, and insert a message ONLY into a conversation they
--      participate in (as themselves). A BEFORE UPDATE trigger on messages
--      allows ONLY the is_read flag to change, so a participant can never
--      rewrite another user's message body through the API.
--   2. Application (app/dashboard/messages/scope.ts): conversation
--      CREATION is validated server-side before any row is written —
--      requester is a student enrolled in course X and the other party
--      teaches X (or the reverse), or both are staff of the same academy,
--      or an admin is involved. Scope is re-checked on EVERY read and
--      write in the page loads and server actions; RLS alone never decides
--      who may talk to whom.
--
-- Why a SECURITY DEFINER helper: RLS policies on conversations /
-- conversation_participants / messages all need "is the caller a
-- participant of conversation X?". Answering that by querying
-- conversation_participants from inside its own policy would recurse
-- (Postgres re-applies RLS to the subquery). private.is_conversation_
-- participant() runs as the table owner and bypasses RLS, so policies
-- stay flat — the same pattern as private.is_admin() /
-- private.can_manage_course() in 20261124101500.
--
-- Grants: the blanket grant in 20261124101500:217 covered only tables
-- that existed then, so this migration grants explicitly on the new
-- tables. Anon gets nothing; authenticated gets SELECT + INSERT where
-- the app needs it and UPDATE only on messages (is_read) — no DELETE
-- anywhere, and no UPDATE on conversations / conversation_participants.
--
-- Conventions: SECURITY DEFINER functions with `set search_path = ''`
-- and schema-qualified objects, same as 20261126080000 and
-- 20261130010000.
-- =============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------------
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  course_id uuid references public.courses(id) on delete set null,
  created_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.conversation_participants (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) >= 1 and char_length(body) <= 5000),
  created_at timestamptz not null default now(),
  is_read boolean not null default false
);

create index if not exists conversation_participants_user_idx
  on public.conversation_participants(user_id, conversation_id);
create index if not exists messages_conversation_idx
  on public.messages(conversation_id, created_at);
create index if not exists messages_unread_idx
  on public.messages(conversation_id, created_at) where is_read = false;

-- ---------------------------------------------------------------------------
-- 2. Grants (explicit: the 20261124 blanket grant predates these tables)
-- ---------------------------------------------------------------------------
grant select, insert on public.conversations to authenticated;
grant select, insert on public.conversation_participants to authenticated;
grant select, insert, update on public.messages to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Membership helper (SECURITY DEFINER — bypasses RLS, avoids recursion)
-- ---------------------------------------------------------------------------
create or replace function private.is_conversation_participant(target_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.conversation_participants p
    where p.conversation_id = target_conversation_id
      and p.user_id = (select auth.uid())
  );
$$;

revoke all on function private.is_conversation_participant(uuid) from public, anon;
grant execute on function private.is_conversation_participant(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Row level security
-- ---------------------------------------------------------------------------
alter table public.conversations enable row level security;
alter table public.conversation_participants enable row level security;
alter table public.messages enable row level security;

-- Conversations: a user sees only conversations they participate in.
-- Insert: only as themselves (created_by = auth.uid()); who they may
-- open a conversation WITH is decided by the app scope check, not RLS.
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'conversations' and policyname = 'conversations_participant_read') then
    create policy conversations_participant_read on public.conversations
      for select to authenticated
      using ((select private.is_conversation_participant(id)));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'conversations' and policyname = 'conversations_self_create') then
    create policy conversations_self_create on public.conversations
      for insert to authenticated
      with check (created_by = (select auth.uid()));
  end if;

  -- Participants: a user sees their own row plus the other participants
  -- of conversations they are in (needed to show who they talk to).
  -- Insert: only the conversation creator may add participants (they add
  -- themselves + the other party at creation time).
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'conversation_participants' and policyname = 'conversation_participants_read') then
    create policy conversation_participants_read on public.conversation_participants
      for select to authenticated
      using (
        user_id = (select auth.uid())
        or (select private.is_conversation_participant(conversation_id))
      );
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'conversation_participants' and policyname = 'conversation_participants_creator_add') then
    create policy conversation_participants_creator_add on public.conversation_participants
      for insert to authenticated
      with check (
        exists (
          select 1 from public.conversations c
          where c.id = conversation_id
            and c.created_by = (select auth.uid())
        )
      );
  end if;

  -- Messages: read + send only as a participant of the conversation,
  -- and only as yourself (sender_id = auth.uid()).
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'messages' and policyname = 'messages_participant_read') then
    create policy messages_participant_read on public.messages
      for select to authenticated
      using ((select private.is_conversation_participant(conversation_id)));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'messages' and policyname = 'messages_participant_send') then
    create policy messages_participant_send on public.messages
      for insert to authenticated
      with check (
        sender_id = (select auth.uid())
        and (select private.is_conversation_participant(conversation_id))
      );
  end if;

  -- Messages UPDATE: only a participant who is NOT the sender may update,
  -- and the trigger below restricts the change to the is_read flag, so
  -- marking a message read is the only possible update. Nobody can edit
  -- message bodies, sender, conversation, or timestamps via the API.
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'messages' and policyname = 'messages_participant_mark_read') then
    create policy messages_participant_mark_read on public.messages
      for update to authenticated
      using (
        sender_id <> (select auth.uid())
        and (select private.is_conversation_participant(conversation_id))
      )
      with check (
        sender_id <> (select auth.uid())
        and (select private.is_conversation_participant(conversation_id))
      );
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 5. Trigger: an UPDATE on messages may change ONLY is_read.
--    (RLS restricts WHICH rows / WHO; this restricts WHAT may change.)
-- ---------------------------------------------------------------------------
create or replace function public.messages_only_is_read_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.id is distinct from old.id
     or new.conversation_id is distinct from old.conversation_id
     or new.sender_id is distinct from old.sender_id
     or new.body is distinct from old.body
     or new.created_at is distinct from old.created_at then
    raise exception 'only_is_read_may_change';
  end if;
  return new;
end;
$$;

revoke all on function public.messages_only_is_read_update() from public, anon;

drop trigger if exists messages_only_is_read_update on public.messages;
create trigger messages_only_is_read_update
  before update on public.messages
  for each row execute function public.messages_only_is_read_update();

-- ---------------------------------------------------------------------------
-- 6. Scope RPCs (SECURITY DEFINER — the app calls these server-side).
--
-- WHY RPCs INSTEAD OF DIRECT TABLE READS: two live RLS policies block
-- the reads the messaging UI needs, and widening them would leak data:
--   * profiles_read_self_or_admin (20261121071231:147): a non-admin can
--     SELECT only their OWN profile row — so a student cannot read a
--     teacher's display_name (and vice versa) through the API at all.
--   * user_roles_read_self_or_admin (20261121071231:161): same for roles.
--   * course_enrollments / course_teachers / academy_memberships have no
--     confirmed cross-user read policy in Git (academy_memberships itself
--     was built live, outside Git — its columns academy_id/user_id/role
--     are confirmed only via private.is_academy_manager in 20261124101500).
-- The functions below run as the table owner, enforce the scope rules in
-- SQL, and return ONLY what the UI needs (ids + display names + course
-- titles — never emails). The app still re-checks participation with
-- direct RLS-readable queries on every page load and server action, so
-- the RPCs are the scope gate and RLS remains the row-level backstop.
-- Scope rule (same in all three functions): a conversation may be opened
-- when the requester is a student enrolled in course X and the other
-- party teaches X (or the reverse), or both are staff of the same
-- academy (academy_memberships or academy_staff_permissions), or an
-- admin is involved (either side). Nobody else is ever listed.
-- ---------------------------------------------------------------------------
create or replace function public.can_message(
  p_other_id uuid,
  p_course_id uuid default null
)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_caller uuid := auth.uid();
begin
  if v_caller is null or p_other_id is null or v_caller = p_other_id then
    return false;
  end if;
  if not exists (select 1 from public.profiles where id = p_other_id) then
    return false;
  end if;

  -- An admin is involved (either side may message anyone).
  if (select private.is_admin())
     or exists (select 1 from public.user_roles where user_id = p_other_id and role = 'admin'::public.app_role) then
    return true;
  end if;

  -- Shared course: one side enrolled (active/completed), the other teaches.
  if p_course_id is not null then
    return exists (
      select 1
      from public.course_enrollments ce
      join public.course_teachers ct on ct.course_id = ce.course_id
      where ce.course_id = p_course_id
        and ce.status in ('active', 'completed')
        and ((ce.student_id = v_caller and ct.teacher_id = p_other_id)
             or (ce.student_id = p_other_id and ct.teacher_id = v_caller))
    );
  end if;

  if exists (
    select 1
    from public.course_enrollments ce
    join public.course_teachers ct on ct.course_id = ce.course_id
    where ce.status in ('active', 'completed')
      and ((ce.student_id = v_caller and ct.teacher_id = p_other_id)
           or (ce.student_id = p_other_id and ct.teacher_id = v_caller))
  ) then
    return true;
  end if;

  -- Both staff of the same academy (membership or staff permission).
  if exists (
    select 1
    from public.academy_memberships m1
    join public.academy_memberships m2 on m2.academy_id = m1.academy_id
    where m1.user_id = v_caller and m2.user_id = p_other_id
  ) then
    return true;
  end if;

  return exists (
    select 1
    from public.academy_staff_permissions p1
    join public.academy_staff_permissions p2 on p2.academy_id = p1.academy_id
    where p1.user_id = v_caller and p2.user_id = p_other_id
  );
end;
$$;

-- One row per (messageable user, shared course); course columns are null
-- for admin / academy counterparts. Admins see every profile.
create or replace function public.get_messageable_users()
returns table (
  user_id uuid,
  display_name text,
  roles text[],
  course_id uuid,
  course_title_ar text,
  course_title_en text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_caller uuid := auth.uid();
begin
  if v_caller is null then
    return;
  end if;

  -- Admin caller: everybody (course context none).
  if (select private.is_admin()) then
    return query
      select p.id, p.display_name,
        coalesce((select array_agg(r.role::text) from public.user_roles r where r.user_id = p.id), '{}'::text[]),
        null::uuid, null::text, null::text
      from public.profiles p
      where p.id <> v_caller;
    return;
  end if;

  -- Admins are always messageable (course context none).
  return query
    select p.id, p.display_name,
      coalesce((select array_agg(r.role::text) from public.user_roles r where r.user_id = p.id), '{}'::text[]),
      null::uuid, null::text, null::text
    from public.profiles p
    where p.id <> v_caller
      and exists (select 1 from public.user_roles ur where ur.user_id = p.id and ur.role = 'admin'::public.app_role);

  -- Shared-course counterparts (one row per shared course).
  return query
    select p.id, p.display_name,
      coalesce((select array_agg(r.role::text) from public.user_roles r where r.user_id = p.id), '{}'::text[]),
      c.id, c.title_ar, c.title_en
    from public.profiles p
    join public.course_teachers ct on ct.teacher_id = p.id
    join public.course_enrollments ce on ce.course_id = ct.course_id
    join public.courses c on c.id = ct.course_id
    where ce.student_id = v_caller and ce.status in ('active', 'completed')
      and p.id <> v_caller
  union
    select p.id, p.display_name,
      coalesce((select array_agg(r.role::text) from public.user_roles r where r.user_id = p.id), '{}'::text[]),
      c.id, c.title_ar, c.title_en
    from public.profiles p
    join public.course_enrollments ce on ce.student_id = p.id
    join public.course_teachers ct on ct.course_id = ce.course_id
    join public.courses c on c.id = ce.course_id
    where ct.teacher_id = v_caller and ce.status in ('active', 'completed')
      and p.id <> v_caller;

  -- Same-academy staff (course context none).
  return query
    select p.id, p.display_name,
      coalesce((select array_agg(r.role::text) from public.user_roles r where r.user_id = p.id), '{}'::text[]),
      null::uuid, null::text, null::text
    from public.profiles p
    where p.id <> v_caller
      and (
        exists (
          select 1 from public.academy_memberships m1
          join public.academy_memberships m2 on m2.academy_id = m1.academy_id
          where m1.user_id = v_caller and m2.user_id = p.id
        )
        or exists (
          select 1 from public.academy_staff_permissions sp1
          join public.academy_staff_permissions sp2 on sp2.academy_id = sp1.academy_id
          where sp1.user_id = v_caller and sp2.user_id = p.id
        )
      );
end;
$$;

-- Display names of the OTHER participants of a conversation. Returns zero
-- rows when the caller does not participate — the conversation's existence
-- and its other participants are never leaked to outsiders.
create or replace function public.get_conversation_peers(p_conversation_id uuid)
returns table (
  user_id uuid,
  display_name text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or p_conversation_id is null then
    return;
  end if;
  if not (select private.is_conversation_participant(p_conversation_id)) then
    return;
  end if;
  return query
    select p.id, p.display_name
    from public.conversation_participants cp
    join public.profiles p on p.id = cp.user_id
    where cp.conversation_id = p_conversation_id
      and cp.user_id <> (select auth.uid())
    order by p.display_name;
end;
$$;

revoke all on function public.can_message(uuid, uuid) from public, anon;
grant execute on function public.can_message(uuid, uuid) to authenticated;
revoke all on function public.get_messageable_users() from public, anon;
grant execute on function public.get_messageable_users() to authenticated;
revoke all on function public.get_conversation_peers(uuid) from public, anon;
grant execute on function public.get_conversation_peers(uuid) to authenticated;

commit;

-- =============================================================================
-- VERIFICATION QUERIES (comments only — run manually as the roles shown)
-- =============================================================================
-- -- 1. Tables + RLS on (run as postgres / service role):
-- --    select tablename from pg_tables where schemaname = 'public'
-- --      and tablename in ('conversations', 'conversation_participants', 'messages');
-- --    -- ^ 3 rows.
-- --    select tablename, rowsecurity from pg_tables where schemaname = 'public'
-- --      and tablename in ('conversations', 'conversation_participants', 'messages');
-- --    -- ^ rowsecurity = true on all three.
-- --    select tablename, policyname, cmd from pg_policies where schemaname = 'public'
-- --      and tablename in ('conversations', 'conversation_participants', 'messages');
-- --    -- ^ 7 policies (2 + 2 + 3).
-- --
-- -- 2. A user cannot read a conversation they do not participate in:
-- --    -- as authenticated user A (no conversations yet):
-- --    select * from public.conversations;
-- --    select * from public.messages;
-- --    -- ^ 0 rows each, even if rows exist for other users.
-- --
-- -- 3. A participant cannot rewrite a message body (expect: exception
-- --    'only_is_read_may_change'):
-- --    update public.messages set body = 'forged' where id = '<message_uuid>';
-- --    -- Marking read as a non-sender participant must succeed:
-- --    update public.messages set is_read = true where id = '<message_uuid>';
-- --
-- -- 4. A non-participant cannot send into a conversation (expect: RLS
-- --    violation):
-- --    insert into public.messages (conversation_id, sender_id, body)
-- --    values ('<conversation_uuid>', auth.uid(), 'hello');
-- --
-- -- 5. Grants (run as postgres):
-- --    select table_name, privilege_type from information_schema.table_privileges
-- --    where table_name in ('conversations', 'conversation_participants', 'messages')
-- --      and grantee = 'authenticated' order by 1, 2;
-- --    -- ^ conversations: INSERT, SELECT; conversation_participants:
-- --    --   INSERT, SELECT; messages: INSERT, SELECT, UPDATE. No DELETE.
-- =============================================================================
