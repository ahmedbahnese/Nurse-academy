-- Nurse Academy Phase One: free learning domain and future-ready access rules.
-- Non-destructive: creates new objects only; does not reset, delete, or rewrite existing data.
-- Reconciled from the migration already applied in Supabase (version 20261121085301).

create type public.academy_status as enum ('draft', 'published', 'archived');
create type public.academy_member_role as enum ('owner', 'manager', 'instructor', 'student');
create type public.enrollment_status as enum ('active', 'completed', 'withdrawn');
create type public.lesson_status as enum ('draft', 'published', 'archived');
create type public.access_source as enum ('free_access', 'course_enrollment', 'active_subscription', 'individual_purchase', 'manual_grant');

create table public.academies (
  id uuid primary key default gen_random_uuid(), slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'), name_ar text not null, name_en text not null, description_ar text not null default '', description_en text not null default '', status public.academy_status not null default 'draft', created_by uuid references public.profiles(id) on delete set null, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.academy_memberships (
  academy_id uuid not null references public.academies(id) on delete cascade, user_id uuid not null references public.profiles(id) on delete cascade, role public.academy_member_role not null, created_at timestamptz not null default now(), primary key (academy_id, user_id)
);
create table public.course_academies (
  course_id uuid not null references public.courses(id) on delete cascade, academy_id uuid not null references public.academies(id) on delete cascade, created_at timestamptz not null default now(), primary key (course_id, academy_id)
);
create table public.course_sections (
  id uuid primary key default gen_random_uuid(), course_id uuid not null references public.courses(id) on delete cascade, position integer not null check (position >= 0), title_ar text not null, title_en text not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique (course_id, position)
);
create table public.course_lessons (
  id uuid primary key default gen_random_uuid(), section_id uuid not null references public.course_sections(id) on delete cascade, slug text not null check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'), position integer not null check (position >= 0), title_ar text not null, title_en text not null, summary_ar text not null default '', summary_en text not null default '', content_ar text not null default '', content_en text not null default '', lesson_type text not null default 'text' check (lesson_type in ('text', 'video', 'mixed')), status public.lesson_status not null default 'draft', duration_minutes integer check (duration_minutes is null or duration_minutes >= 0), created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique (section_id, slug), unique (section_id, position)
);
create table public.lesson_resources (
  id uuid primary key default gen_random_uuid(), lesson_id uuid not null references public.course_lessons(id) on delete cascade, title_ar text not null, title_en text not null, resource_type text not null check (resource_type in ('file', 'link', 'video')), storage_path text, external_url text, is_public boolean not null default false, position integer not null default 0 check (position >= 0), created_at timestamptz not null default now(), updated_at timestamptz not null default now(), check (storage_path is not null or external_url is not null)
);
create table public.course_enrollments (
  id uuid primary key default gen_random_uuid(), course_id uuid not null references public.courses(id) on delete cascade, student_id uuid not null references public.profiles(id) on delete cascade, status public.enrollment_status not null default 'active', enrolled_at timestamptz not null default now(), completed_at timestamptz, updated_at timestamptz not null default now(), unique (course_id, student_id), check (completed_at is null or status = 'completed')
);
create table public.learning_progress (
  id uuid primary key default gen_random_uuid(), lesson_id uuid not null references public.course_lessons(id) on delete cascade, student_id uuid not null references public.profiles(id) on delete cascade, progress_percent numeric(5,2) not null default 0 check (progress_percent >= 0 and progress_percent <= 100), completed_at timestamptz, last_viewed_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique (lesson_id, student_id), check ((progress_percent < 100 and completed_at is null) or (progress_percent = 100 and completed_at is not null))
);
create table public.content_access_rules (
  id uuid primary key default gen_random_uuid(), course_id uuid references public.courses(id) on delete cascade, lesson_id uuid references public.course_lessons(id) on delete cascade, source public.access_source not null, priority integer not null default 0 check (priority >= 0), is_active boolean not null default true, created_at timestamptz not null default now(), check ((course_id is not null and lesson_id is null) or (course_id is null and lesson_id is not null))
);
create table public.audit_events (
  id uuid primary key default gen_random_uuid(), actor_id uuid references public.profiles(id) on delete set null, action text not null, entity_type text not null, entity_id uuid, metadata jsonb not null default '{}'::jsonb, created_at timestamptz not null default now()
);

create index academies_status_idx on public.academies(status);
create index academy_memberships_user_idx on public.academy_memberships(user_id);
create index academy_memberships_role_idx on public.academy_memberships(academy_id, role);
create index course_academies_academy_idx on public.course_academies(academy_id);
create index course_sections_course_position_idx on public.course_sections(course_id, position);
create index course_lessons_section_position_idx on public.course_lessons(section_id, position);
create index lesson_resources_lesson_position_idx on public.lesson_resources(lesson_id, position);
create index course_enrollments_student_status_idx on public.course_enrollments(student_id, status);
create index course_enrollments_course_status_idx on public.course_enrollments(course_id, status);
create index learning_progress_student_idx on public.learning_progress(student_id, updated_at desc);
create index learning_progress_lesson_idx on public.learning_progress(lesson_id);
create index content_access_rules_course_idx on public.content_access_rules(course_id, is_active, priority);
create index content_access_rules_lesson_idx on public.content_access_rules(lesson_id, is_active, priority);
create index audit_events_actor_created_idx on public.audit_events(actor_id, created_at desc);

alter table public.academies enable row level security;
alter table public.academy_memberships enable row level security;
alter table public.course_academies enable row level security;
alter table public.course_sections enable row level security;
alter table public.course_lessons enable row level security;
alter table public.lesson_resources enable row level security;
alter table public.course_enrollments enable row level security;
alter table public.learning_progress enable row level security;
alter table public.content_access_rules enable row level security;
alter table public.audit_events enable row level security;

create policy academies_public_read on public.academies for select to anon, authenticated using (status = 'published' or (select private.is_admin()) or created_by = (select auth.uid()));
create policy academies_admin_insert on public.academies for insert to authenticated with check ((select private.is_admin()) and created_by = (select auth.uid()));
create policy academies_admin_update on public.academies for update to authenticated using ((select private.is_admin()) or created_by = (select auth.uid())) with check ((select private.is_admin()) or created_by = (select auth.uid()));
create policy academy_memberships_self_read on public.academy_memberships for select to authenticated using (user_id = (select auth.uid()) or (select private.is_admin()));
create policy academy_memberships_admin_write on public.academy_memberships for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy course_academies_public_read on public.course_academies for select to anon, authenticated using (exists (select 1 from public.courses c where c.id = course_id and (c.status = 'published' or (select private.is_admin()))));
create policy course_academies_admin_write on public.course_academies for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy course_sections_public_read on public.course_sections for select to anon, authenticated using (exists (select 1 from public.courses c where c.id = course_id and (c.status = 'published' or (select private.is_admin()))));
create policy course_sections_admin_write on public.course_sections for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy course_lessons_public_read on public.course_lessons for select to anon, authenticated using (status = 'published' and exists (select 1 from public.course_sections s join public.courses c on c.id = s.course_id where s.id = section_id and c.status = 'published'));
create policy course_lessons_admin_write on public.course_lessons for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy lesson_resources_public_read on public.lesson_resources for select to anon, authenticated using (is_public and exists (select 1 from public.course_lessons l join public.course_sections s on s.id = l.section_id join public.courses c on c.id = s.course_id where l.id = lesson_id and l.status = 'published' and c.status = 'published'));
create policy lesson_resources_student_read on public.lesson_resources for select to authenticated using (exists (select 1 from public.course_lessons l join public.course_sections s on s.id = l.section_id join public.course_enrollments e on e.course_id = s.course_id where l.id = lesson_id and e.student_id = (select auth.uid()) and e.status in ('active', 'completed')));
create policy lesson_resources_admin_write on public.lesson_resources for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy course_enrollments_self_read on public.course_enrollments for select to authenticated using (student_id = (select auth.uid()) or (select private.is_admin()));
create policy course_enrollments_self_insert on public.course_enrollments for insert to authenticated with check (student_id = (select auth.uid()));
create policy course_enrollments_self_update on public.course_enrollments for update to authenticated using (student_id = (select auth.uid()) or (select private.is_admin())) with check (student_id = (select auth.uid()) or (select private.is_admin()));
create policy learning_progress_self_read on public.learning_progress for select to authenticated using (student_id = (select auth.uid()) or (select private.is_admin()));
create policy learning_progress_self_insert on public.learning_progress for insert to authenticated with check (student_id = (select auth.uid()));
create policy learning_progress_self_update on public.learning_progress for update to authenticated using (student_id = (select auth.uid()) or (select private.is_admin())) with check (student_id = (select auth.uid()) or (select private.is_admin()));
create policy content_access_rules_admin_read on public.content_access_rules for select to authenticated using ((select private.is_admin()));
create policy content_access_rules_admin_write on public.content_access_rules for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy audit_events_admin_read on public.audit_events for select to authenticated using ((select private.is_admin()));
create policy audit_events_admin_insert on public.audit_events for insert to authenticated with check (actor_id = (select auth.uid()) and (select private.is_admin()));

create trigger academies_set_updated_at before update on public.academies for each row execute function public.set_updated_at();
create trigger course_sections_set_updated_at before update on public.course_sections for each row execute function public.set_updated_at();
create trigger course_lessons_set_updated_at before update on public.course_lessons for each row execute function public.set_updated_at();
create trigger lesson_resources_set_updated_at before update on public.lesson_resources for each row execute function public.set_updated_at();
create trigger course_enrollments_set_updated_at before update on public.course_enrollments for each row execute function public.set_updated_at();
create trigger learning_progress_set_updated_at before update on public.learning_progress for each row execute function public.set_updated_at();
