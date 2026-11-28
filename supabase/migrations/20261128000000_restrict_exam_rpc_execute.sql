-- Exam RPCs are SECURITY DEFINER and must only be callable by signed-in users.
-- Applied to Supabase as migration "restrict_exam_rpc_execute".
revoke execute on function public.get_exam_questions(uuid) from public, anon;
revoke execute on function public.start_exam(uuid) from public, anon;
revoke execute on function public.submit_exam_attempt(uuid, jsonb) from public, anon;
grant execute on function public.get_exam_questions(uuid) to authenticated;
grant execute on function public.start_exam(uuid) to authenticated;
grant execute on function public.submit_exam_attempt(uuid, jsonb) to authenticated;
