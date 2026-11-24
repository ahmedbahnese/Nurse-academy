begin;

create type public.academy_staff_permission as enum (
  'content_manager', 'student_support', 'data_entry', 'academy_moderator'
);

create table public.academy_staff_permissions (
  academy_id uuid not null references public.academies(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  permission public.academy_staff_permission not null,
  assigned_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (academy_id, user_id, permission)
);

create table public.exams (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  title_ar text not null,
  title_en text not null,
  instructions_ar text not null default '',
  instructions_en text not null default '',
  duration_minutes integer check (duration_minutes is null or duration_minutes > 0),
  pass_percent numeric not null default 60 check (pass_percent >= 0 and pass_percent <= 100),
  max_attempts integer not null default 1 check (max_attempts > 0),
  randomize_questions boolean not null default false,
  status text not null default 'draft' check (status in ('draft','published','archived')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.exam_questions (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams(id) on delete cascade,
  question_type text not null check (question_type in ('mcq','true_false','multiple_choice','essay')),
  prompt_ar text not null,
  prompt_en text not null,
  points numeric not null default 1 check (points > 0),
  position integer not null default 0 check (position >= 0),
  answer_key jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (exam_id, position)
);

create table public.exam_attempts (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  attempt_number integer not null check (attempt_number > 0),
  status text not null default 'in_progress' check (status in ('in_progress','submitted','graded','expired')),
  answers jsonb not null default '{}'::jsonb,
  score_percent numeric check (score_percent is null or (score_percent >= 0 and score_percent <= 100)),
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  graded_at timestamptz,
  unique (exam_id, student_id, attempt_number)
);

create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  title_ar text not null,
  title_en text not null,
  instructions_ar text not null default '',
  instructions_en text not null default '',
  due_at timestamptz,
  allow_resubmission boolean not null default false,
  status text not null default 'draft' check (status in ('draft','published','archived')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.assignment_submissions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  attempt_number integer not null default 1 check (attempt_number > 0),
  storage_path text,
  text_answer text not null default '',
  status text not null default 'submitted' check (status in ('submitted','graded','returned')),
  grade numeric check (grade is null or grade >= 0),
  feedback text not null default '',
  submitted_at timestamptz not null default now(),
  graded_at timestamptz,
  unique (assignment_id, student_id, attempt_number)
);

create table public.certificates (
  id uuid primary key default gen_random_uuid(),
  certificate_number text not null unique,
  student_id uuid not null references public.profiles(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  issued_at timestamptz not null default now(),
  revoked_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  unique (student_id, course_id)
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title_ar text not null,
  title_en text not null,
  body_ar text not null default '',
  body_en text not null default '',
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.opportunities (
  id uuid primary key default gen_random_uuid(),
  title_ar text not null,
  title_en text not null,
  description_ar text not null default '',
  description_en text not null default '',
  opportunity_type text not null check (opportunity_type in ('scholarship','external_course','training','conference','professional_development','job')),
  country text not null default '',
  specialty text not null default '',
  deadline_at timestamptz,
  source_url text not null check (source_url ~ '^https://'),
  source_name text not null default '',
  verified_at timestamptz,
  status text not null default 'draft' check (status in ('draft','published','expired','archived')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.cms_pages (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  title_ar text not null,
  title_en text not null,
  body_ar text not null default '',
  body_en text not null default '',
  status text not null default 'draft' check (status in ('draft','published','archived')),
  published_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.media_assets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references public.profiles(id) on delete set null,
  academy_id uuid references public.academies(id) on delete cascade,
  course_id uuid references public.courses(id) on delete cascade,
  storage_path text not null,
  file_name text not null,
  mime_type text not null,
  byte_size bigint not null check (byte_size >= 0),
  is_private boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null default '',
  provider text not null default 'disabled',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.ai_conversations(id) on delete cascade,
  role text not null check (role in ('user','assistant','system')),
  content text not null,
  sources jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index academy_staff_permissions_user_idx on public.academy_staff_permissions(user_id);
create index exams_course_idx on public.exams(course_id, status);
create index exam_questions_exam_idx on public.exam_questions(exam_id, position);
create index exam_attempts_student_idx on public.exam_attempts(student_id, exam_id);
create index assignments_course_idx on public.assignments(course_id, status);
create index assignment_submissions_student_idx on public.assignment_submissions(student_id, assignment_id);
create index certificates_student_idx on public.certificates(student_id, issued_at desc);
create index certificates_course_idx on public.certificates(course_id, issued_at desc);
create index notifications_user_idx on public.notifications(user_id, created_at desc);
create index opportunities_status_idx on public.opportunities(status, deadline_at);
create index cms_pages_status_idx on public.cms_pages(status, published_at);
create index media_assets_owner_idx on public.media_assets(owner_id, created_at desc);
create index ai_conversations_user_idx on public.ai_conversations(user_id, updated_at desc);
create index ai_messages_conversation_idx on public.ai_messages(conversation_id, created_at);

create or replace function private.is_academy_manager(target_academy_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select (select private.is_admin()) or exists (
    select 1 from public.academy_memberships m
    where m.academy_id = target_academy_id
      and m.user_id = (select auth.uid())
      and m.role in ('owner'::public.academy_member_role, 'manager'::public.academy_member_role)
  );
$$;

create or replace function private.can_manage_course(target_course_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select (select private.is_admin())
    or exists (select 1 from public.course_teachers t where t.course_id = target_course_id and t.teacher_id = (select auth.uid()))
    or exists (
      select 1 from public.course_academies ca
      where ca.course_id = target_course_id and (select private.is_academy_manager(ca.academy_id))
    )
    or exists (
      select 1 from public.course_academies ca
      join public.academy_staff_permissions p on p.academy_id = ca.academy_id
      where ca.course_id = target_course_id and p.user_id = (select auth.uid()) and p.permission = 'content_manager'
    );
$$;

grant usage on type public.academy_staff_permission to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;

alter table public.academy_staff_permissions enable row level security;
alter table public.exams enable row level security;
alter table public.exam_questions enable row level security;
alter table public.exam_attempts enable row level security;
alter table public.assignments enable row level security;
alter table public.assignment_submissions enable row level security;
alter table public.certificates enable row level security;
alter table public.notifications enable row level security;
alter table public.opportunities enable row level security;
alter table public.cms_pages enable row level security;
alter table public.media_assets enable row level security;
alter table public.ai_conversations enable row level security;
alter table public.ai_messages enable row level security;

create policy academy_staff_permissions_read on public.academy_staff_permissions for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_academy_manager(academy_id)));
create policy academy_staff_permissions_manage on public.academy_staff_permissions for all to authenticated
  using ((select private.is_academy_manager(academy_id)))
  with check ((select private.is_academy_manager(academy_id)));

create policy exams_public_read on public.exams for select to anon, authenticated
  using (status = 'published' and exists (select 1 from public.courses c where c.id = course_id and c.status = 'published'));
create policy exams_manager_manage on public.exams for all to authenticated
  using ((select private.can_manage_course(course_id))) with check ((select private.can_manage_course(course_id)));
create policy exam_questions_public_read on public.exam_questions for select to authenticated
  using (exists (select 1 from public.exams e where e.id = exam_id and e.status = 'published'));
create policy exam_questions_manager_manage on public.exam_questions for all to authenticated
  using (exists (select 1 from public.exams e where e.id = exam_id and (select private.can_manage_course(e.course_id))))
  with check (exists (select 1 from public.exams e where e.id = exam_id and (select private.can_manage_course(e.course_id))));
create policy exam_attempts_self_read on public.exam_attempts for select to authenticated using (student_id = (select auth.uid()) or (select private.is_admin()));
create policy exam_attempts_self_insert on public.exam_attempts for insert to authenticated with check (student_id = (select auth.uid()));
create policy exam_attempts_self_update on public.exam_attempts for update to authenticated using (student_id = (select auth.uid())) with check (student_id = (select auth.uid()));
create policy exam_attempts_manager_read on public.exam_attempts for select to authenticated
  using (exists (select 1 from public.exams e where e.id = exam_id and (select private.can_manage_course(e.course_id))));

create policy assignments_public_read on public.assignments for select to authenticated
  using (status = 'published' and exists (select 1 from public.courses c where c.id = course_id and c.status = 'published'));
create policy assignments_manager_manage on public.assignments for all to authenticated
  using ((select private.can_manage_course(course_id))) with check ((select private.can_manage_course(course_id)));
create policy submissions_self_read on public.assignment_submissions for select to authenticated using (student_id = (select auth.uid()) or (select private.is_admin()));
create policy submissions_self_insert on public.assignment_submissions for insert to authenticated with check (student_id = (select auth.uid()));
create policy submissions_self_update on public.assignment_submissions for update to authenticated using (student_id = (select auth.uid())) with check (student_id = (select auth.uid()));
create policy submissions_manager_read on public.assignment_submissions for select to authenticated
  using (exists (select 1 from public.assignments a where a.id = assignment_id and (select private.can_manage_course(a.course_id))));
create policy submissions_manager_update on public.assignment_submissions for update to authenticated
  using (exists (select 1 from public.assignments a where a.id = assignment_id and (select private.can_manage_course(a.course_id))))
  with check (exists (select 1 from public.assignments a where a.id = assignment_id and (select private.can_manage_course(a.course_id))));

create policy certificates_public_verify on public.certificates for select to anon, authenticated using (revoked_at is null);
create policy certificates_admin_manage on public.certificates for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy certificates_self_read on public.certificates for select to authenticated using (student_id = (select auth.uid()));
create policy notifications_self_manage on public.notifications for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy opportunities_public_read on public.opportunities for select to anon, authenticated using (status = 'published');
create policy opportunities_admin_manage on public.opportunities for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy cms_public_read on public.cms_pages for select to anon, authenticated using (status = 'published');
create policy cms_admin_manage on public.cms_pages for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy media_owner_read on public.media_assets for select to authenticated using (owner_id = (select auth.uid()) or (select private.is_admin()));
create policy media_owner_manage on public.media_assets for all to authenticated using (owner_id = (select auth.uid()) or (select private.is_admin())) with check (owner_id = (select auth.uid()) or (select private.is_admin()));
create policy ai_conversations_self_manage on public.ai_conversations for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy ai_messages_self_manage on public.ai_messages for all to authenticated
  using (exists (select 1 from public.ai_conversations c where c.id = conversation_id and c.user_id = (select auth.uid())))
  with check (exists (select 1 from public.ai_conversations c where c.id = conversation_id and c.user_id = (select auth.uid())));

create policy course_sections_manager_manage on public.course_sections for all to authenticated
  using ((select private.can_manage_course(course_id))) with check ((select private.can_manage_course(course_id)));
create policy course_lessons_manager_manage on public.course_lessons for all to authenticated
  using (exists (select 1 from public.course_sections s where s.id = section_id and (select private.can_manage_course(s.course_id))))
  with check (exists (select 1 from public.course_sections s where s.id = section_id and (select private.can_manage_course(s.course_id))));
create policy lesson_resources_manager_manage on public.lesson_resources for all to authenticated
  using (exists (select 1 from public.course_lessons l join public.course_sections s on s.id = l.section_id where l.id = lesson_id and (select private.can_manage_course(s.course_id))))
  with check (exists (select 1 from public.course_lessons l join public.course_sections s on s.id = l.section_id where l.id = lesson_id and (select private.can_manage_course(s.course_id))));

revoke all on function private.is_academy_manager(uuid) from public, anon;
revoke all on function private.can_manage_course(uuid) from public, anon;
grant execute on function private.is_academy_manager(uuid) to authenticated;
grant execute on function private.can_manage_course(uuid) to authenticated;

commit;
