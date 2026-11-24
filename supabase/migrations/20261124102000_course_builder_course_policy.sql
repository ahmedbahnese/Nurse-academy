begin;
create policy courses_assigned_manager_update
  on public.courses for update to authenticated
  using ((select private.can_manage_course(id)))
  with check ((select private.can_manage_course(id)));
commit;
