-- Nurse Academy Phase One hardening (reconciled from applied migration 20261121085334).
create index academies_created_by_idx on public.academies(created_by);

drop policy if exists academy_memberships_admin_write on public.academy_memberships;
create policy academy_memberships_admin_insert on public.academy_memberships for insert to authenticated with check ((select private.is_admin()));
create policy academy_memberships_admin_update on public.academy_memberships for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy academy_memberships_admin_delete on public.academy_memberships for delete to authenticated using ((select private.is_admin()));

drop policy if exists course_academies_admin_write on public.course_academies;
create policy course_academies_admin_insert on public.course_academies for insert to authenticated with check ((select private.is_admin()));
create policy course_academies_admin_update on public.course_academies for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy course_academies_admin_delete on public.course_academies for delete to authenticated using ((select private.is_admin()));

drop policy if exists course_sections_admin_write on public.course_sections;
create policy course_sections_admin_insert on public.course_sections for insert to authenticated with check ((select private.is_admin()));
create policy course_sections_admin_update on public.course_sections for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy course_sections_admin_delete on public.course_sections for delete to authenticated using ((select private.is_admin()));

drop policy if exists course_lessons_admin_write on public.course_lessons;
create policy course_lessons_admin_insert on public.course_lessons for insert to authenticated with check ((select private.is_admin()));
create policy course_lessons_admin_update on public.course_lessons for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy course_lessons_admin_delete on public.course_lessons for delete to authenticated using ((select private.is_admin()));

drop policy if exists lesson_resources_admin_write on public.lesson_resources;
create policy lesson_resources_admin_insert on public.lesson_resources for insert to authenticated with check ((select private.is_admin()));
create policy lesson_resources_admin_update on public.lesson_resources for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy lesson_resources_admin_delete on public.lesson_resources for delete to authenticated using ((select private.is_admin()));

drop policy if exists content_access_rules_admin_write on public.content_access_rules;
create policy content_access_rules_admin_insert on public.content_access_rules for insert to authenticated with check ((select private.is_admin()));
create policy content_access_rules_admin_update on public.content_access_rules for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy content_access_rules_admin_delete on public.content_access_rules for delete to authenticated using ((select private.is_admin()));
