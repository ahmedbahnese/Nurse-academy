# B2 storage, direct uploads & backups (Batch 31B)

Everything here is **env-gated and off by default**. With no `B2_*` env set,
media delivery and uploads behave exactly as before (Supabase Storage).
Nothing in this batch deletes or moves existing Supabase objects.

## What changed in code

| Piece | File |
|---|---|
| B2 S3-compatible layer (SigV4, no new deps) | `lib/b2-storage.ts` |
| Lesson-resource delivery → presigned B2 GET when enabled | `app/api/resources/[id]/route.ts` |
| Admin media delivery → presigned B2 GET when enabled | `app/api/media/[id]/route.ts` |
| Direct upload step 1: authorize + signed URL | `app/api/instructor/upload-url/route.ts` |
| Direct upload step 2: verify object + insert row | `app/api/instructor/upload-complete/route.ts` |
| Uploader UI: direct flow, progress, small-file fallback | `components/multi-file-resource-upload.tsx` |
| Copy Supabase bucket → B2 (resumable, verified) | `scripts/migrate-media-to-b2.mjs` |
| Encrypted DB backup → B2, keep newest 2 | `scripts/backup-to-b2.mjs` (+ `scripts/b2-s3.mjs`) |
| Weekly backup workflow (staged, not active) | `stage/backup-workflow.yml` → `.github/workflows/backup-to-b2.yml` |

Direct uploads fix files over ~4.5 MB (the Vercel function body limit)
being rejected before our code ran, even though the limit is 50 MB. The
browser now PUTs bytes straight to storage: Supabase signed upload URL
today, B2 presigned PUT once B2 media is enabled. The old
`POST /api/instructor/upload-resource` route is untouched and is the
automatic fallback for files ≤ 4 MB if the direct flow fails before the
PUT succeeds.

**Not yet direct:** admin media upload (`app/admin/media/actions.ts`) is
still a proxied server action, so >~4.5 MB admin media files have the
same limit. It can reuse the upload-url/complete pattern later; lesson
resources (the video path) are covered now.

## Turning B2 on (Ahmed's steps, in order)

1. Create a **private** B2 bucket (free tier) and a **bucket-restricted**
   application key with read/write/list/delete on that bucket only.
2. Add a bucket **CORS rule** allowing `PUT` (and `GET`/`HEAD`) from
   `https://nurseacdemy.vercel.app` with the `Content-Type` header —
   required for browser direct-to-B2 uploads. (B2 console → bucket →
   CORS Rules, or `b2_update_bucket`.)
3. Set in Vercel (Production, server-side only — never `NEXT_PUBLIC_`):
   `B2_KEY_ID`, `B2_APPLICATION_KEY`, `B2_BUCKET`, `B2_ENDPOINT`
   (e.g. `s3.eu-central-003.backblazeb2.com`), `B2_REGION`.
   **Leave `B2_MEDIA_ENABLED` unset for now.**
4. Run the copy from a machine with the script env (service-role key is
   required because the Supabase bucket is private; keep it out of
   Vercel):
   `node scripts/migrate-media-to-b2.mjs --dry-run` then without the flag.
   It skips objects already copied at the same size, verifies counts and
   sizes, never deletes the source, and exits non-zero on any mismatch.
5. Spot-check a few objects in B2, then set `B2_MEDIA_ENABLED=1` in
   Vercel and redeploy. Delivery + new uploads now use B2 with the same
   `storage_path` values; no DB change.
6. Rollback at any time: unset `B2_MEDIA_ENABLED` and redeploy. Objects
   uploaded while B2 was enabled exist only in B2, so after real uploads
   happen, rolling back delivery would break those newest files — copy
   them back first (the migration script only goes Supabase → B2).

Note: while `B2_MEDIA_ENABLED=1`, delivery presigns without a per-request
existence check (that round-trip is the latency Batch 26 removed). That
is why step 4's verification must pass before step 5.

## Backups

`scripts/backup-to-b2.mjs`: `pg_dump` → gzip → AES-256-GCM
(`BACKUP_ENCRYPTION_KEY`, base64 32 bytes) → `backups/nurse-academy-<UTC>.sql.gz.enc`
in B2 → HEAD-verify → prune to newest `BACKUP_KEEP` (default 2). Pruning
only runs after a verified upload and only touches its own naming scheme.

- The encryption key must live in Ahmed's vault **and** GitHub Actions
  secrets. Lose it and the backups are unopenable — by design.
- `DATABASE_URL` for CI: use the direct/session-pooler connection string;
  `pg_dump` major version must be ≥ the server's (the workflow installs
  `postgresql-client`).
- Format: `NABK1` magic | 12-byte IV | 16-byte GCM tag | ciphertext.
  Restore outline: download, split header, AES-256-GCM decrypt with the
  key, gunzip, `psql` into a fresh project. Test a restore into a
  throwaway project before trusting the schedule.
- The weekly workflow is staged at `stage/backup-workflow.yml`; it only
  runs once placed under `.github/workflows/` with the secrets set
  (`DATABASE_URL`, `BACKUP_ENCRYPTION_KEY`, `B2_*`).

## Admin one-time migration endpoint (Batch 32)

Alternative to running the script locally: sign in as admin and open
`/admin/media-migration` (also in the control hub). It calls
`GET/POST /api/admin/media-migration` (admin effective role only;
role-preview is blocked):

- `GET` — B2 status: configured?, bucket reachable?, object count/bytes,
  plus the source↔B2 key+size comparison. Env var names only, never values.
- `POST {cursor?, maxObjects?, maxBytes?}` — copy one chunk (default
  10 objects / ~64 MB / ~50 s), returns progress + `nextCursor`; the page
  loops until `done`. Same-size objects are skipped, failures are listed
  and retried by a fresh run, the source is never deleted.
- `POST {mode:"verify"}` — final count+bytes comparison both sides.

Extra env for the endpoint (Vercel Production, server-side only):
`SUPABASE_SERVICE_ROLE_KEY` — required because the private bucket cannot
be listed with the publishable key and an admin session cannot see
unreferenced objects (checklist images). It is used only inside this
admin-gated route, never returned or logged, and can be removed from
Vercel once verification passes and `B2_MEDIA_ENABLED=1` is set.
