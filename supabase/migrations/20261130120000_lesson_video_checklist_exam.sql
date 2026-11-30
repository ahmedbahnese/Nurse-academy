-- =============================================================================
-- 20261130120000_lesson_video_checklist_exam.sql
--
-- Batch 4 — lesson video (plays on-site) + checklist + lesson exam.
--
-- 1. course_lessons.video_url (text, nullable)
--      The lesson video: a YouTube / Vimeo / direct mp4|webm link. The
--      lesson page ALWAYS plays it on-site (embedded player), never as a
--      plain outbound link. See lib/video.ts for the parser.
-- 2. course_lessons.video_allow_external (boolean, default false)
--      Creator toggle: when true the student ALSO sees an "open the source"
--      link that opens the video's own page from the site (target _blank,
--      rel noreferrer). When false there is no outbound link at all — the
--      video can only be watched inside the lesson. Default false is the
--      privacy-preserving choice.
-- 3. course_lessons.checklist (jsonb array, default [])
--      Ordered checklist items the student ticks before the lesson test:
--      [{ "id": "c1", "text_ar": "...", "text_en": "..." }, ...]
--      ids are short slugs (max 40 chars); max 30 items; texts max 300
--      chars. Validated in lib/checklist.ts and in the server actions.
-- 4. lesson_checklist_progress — one row per (lesson, student, item):
--      done flag + done_at. RLS: a student manages ONLY their own rows;
--      a course manager may READ rows of lessons in courses they manage
--      (same join as learning_progress_manager_read, 20261130090000).
-- 5. exams.lesson_id (uuid, nullable, on delete set null)
--      Attaches an exam to one lesson: the lesson page shows the test
--      after the checklist is complete, and the result after submission.
--      An exam without lesson_id keeps the old course-level behaviour.
--
-- Additive only. No DROP / TRUNCATE / DELETE, no policy weakened, no
-- existing column changed. Idempotent guards (if not exists) throughout.
-- =============================================================================
begin;

-- 1 + 2 + 3. Lesson columns.
alter table public.course_lessons
  add column if not exists video_url text;

alter table public.course_lessons
  add column if not exists video_allow_external boolean not null default false;

alter table public.course_lessons
  add column if not exists checklist jsonb not null default '[]'::jsonb;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'course_lessons_video_url_length') then
    alter table public.course_lessons
      add constraint course_lessons_video_url_length
      check (video_url is null or length(video_url) <= 2000);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'course_lessons_checklist_is_array') then
    alter table public.course_lessons
      add constraint course_lessons_checklist_is_array
      check (jsonb_typeof(checklist) = 'array');
  end if;
end
$$;

-- 4. Checklist progress table.
create table if not exists public.lesson_checklist_progress (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.course_lessons(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  item_id text not null check (length(item_id) between 1 and 40),
  done boolean not null default false,
  done_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (lesson_id, student_id, item_id)
);
create index if not exists lesson_checklist_progress_lesson_student_idx
  on public.lesson_checklist_progress (lesson_id, student_id);

alter table public.lesson_checklist_progress enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'lesson_checklist_progress' and policyname = 'lesson_checklist_progress_student_select') then
    create policy lesson_checklist_progress_student_select on public.lesson_checklist_progress
      for select to authenticated
      using (student_id = auth.uid());
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'lesson_checklist_progress' and policyname = 'lesson_checklist_progress_student_insert') then
    create policy lesson_checklist_progress_student_insert on public.lesson_checklist_progress
      for insert to authenticated
      with check (student_id = auth.uid());
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'lesson_checklist_progress' and policyname = 'lesson_checklist_progress_student_update') then
    create policy lesson_checklist_progress_student_update on public.lesson_checklist_progress
      for update to authenticated
      using (student_id = auth.uid())
      with check (student_id = auth.uid());
  end if;
  -- Manager read-only: progress of lessons in courses they manage.
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'lesson_checklist_progress' and policyname = 'lesson_checklist_progress_manager_read') then
    create policy lesson_checklist_progress_manager_read on public.lesson_checklist_progress
      for select to authenticated
      using (exists (select 1 from public.course_lessons l join public.course_sections s on s.id = l.section_id where l.id = lesson_id and (select private.can_manage_course(s.course_id))));
  end if;
end
$$;

-- Grants: the browser (authenticated role) may read/write its own rows
-- through the API; managers read via the policy above. No grants to anon.
grant select, insert, update on public.lesson_checklist_progress to authenticated;
revoke all on public.lesson_checklist_progress from anon;

-- 5. Exam -> lesson link.
alter table public.exams
  add column if not exists lesson_id uuid references public.course_lessons(id) on delete set null;

create index if not exists exams_lesson_id_idx on public.exams (lesson_id);

commit;

-- =============================================================================
-- Verification (run after applying):
--
--   select column_name, data_type, column_default
--     from information_schema.columns
--     where table_schema = 'public' and table_name = 'course_lessons'
--       and column_name in ('video_url', 'video_allow_external', 'checklist');
--   -- expected: 3 rows.
--
--   select policyname, cmd from pg_policies
--     where schemaname = 'public' and tablename = 'lesson_checklist_progress'
--     order by policyname;
--   -- expected: 4 policies (student_select/insert/update + manager_read).
--
--   select column_name from information_schema.columns
--     where table_schema = 'public' and table_name = 'exams'
--       and column_name = 'lesson_id';
--   -- expected: 1 row.
-- =============================================================================
