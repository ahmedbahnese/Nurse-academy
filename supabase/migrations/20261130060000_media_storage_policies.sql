-- Nurse Academy — Media Manager storage policies (STAGED ONLY, not applied)
--
-- Why this file exists
-- --------------------
-- The `course-resources` bucket policies (20261124103000) only allow object
-- names matching ^course/<course-uuid>/... and only for course managers.
-- The Media Manager (app/admin/media) stores standalone assets under
-- media/<uuid>-<safe-name> and uploads them as admin, so both the upload and
-- the signed-URL read are REJECTED by the live bucket policy until these
-- policies exist. Uploads fail honestly with ?status=media-upload-error
-- until this migration is applied; nothing in the app code can work around
-- storage RLS.
--
-- Scope: additive only. No DROP TABLE / DELETE / data changes. New policies
-- on storage.objects for the `media/` prefix only; the existing `course/`
-- policies are untouched. Admin-only write; read is admin or the asset owner
-- (matching the media_assets table policies in 20261124101500).
--
-- Apply: Supabase SQL editor or `supabase db push` after review, then
-- re-test /admin/media upload + /api/media/<id> download as admin.

begin;

drop policy if exists media_admin_upload on storage.objects;
create policy media_admin_upload on storage.objects
for insert to authenticated
with check (
  bucket_id = 'course-resources'
  and name ~ '^media/[^/]+$'
  and (select private.is_admin())
);

drop policy if exists media_admin_read on storage.objects;
create policy media_admin_read on storage.objects
for select to authenticated
using (
  bucket_id = 'course-resources'
  and name ~ '^media/[^/]+$'
  and (
    (select private.is_admin())
    or exists (
      select 1 from public.media_assets a
      where a.storage_path = name
        and a.owner_id = (select auth.uid())
    )
  )
);

drop policy if exists media_admin_delete on storage.objects;
create policy media_admin_delete on storage.objects
for delete to authenticated
using (
  bucket_id = 'course-resources'
  and name ~ '^media/[^/]+$'
  and (select private.is_admin())
);

commit;

-- Verification (run after applying; all three rows must exist):
--   select policyname, cmd from pg_policies
--   where schemaname = 'storage' and tablename = 'objects'
--   and policyname like 'media_admin_%' order by policyname;
-- Live test: as admin, upload a small PDF at /admin/media (expect
-- ?status=media-saved), then open its View/download link (expect the file,
-- delivered via a 1-hour signed URL from /api/media/<id>).
