#!/usr/bin/env node
// Copy every object from the Supabase Storage bucket `course-resources`
// to the private B2 bucket, keeping the exact same keys (storage_path
// values in lesson_resources / media_assets stay valid). Batch 31B.
//
//   node scripts/migrate-media-to-b2.mjs [--dry-run] [--prefix=course/] [--limit=N]
//
// Properties:
//   - Resumable: an object already in B2 with the same size is skipped
//     (HEAD check), so re-running after an interruption continues safely.
//   - Verifies at the end: every source object must exist in B2 with the
//     same size; counts + total bytes are printed. Any mismatch or copy
//     failure exits non-zero and B2_MEDIA_ENABLED must stay OFF.
//   - NEVER deletes or modifies the Supabase source. Rollback = leave
//     B2_MEDIA_ENABLED unset; delivery keeps using Supabase.
//   - Secrets from env only:
//       SUPABASE_URL                 e.g. https://<ref>.supabase.co
//       SUPABASE_SERVICE_ROLE_KEY    REQUIRED — the bucket is private and
//                                    RLS-scoped; the anon/publishable key
//                                    cannot list/download other users'
//                                    objects. Use it only in this script's
//                                    environment, never in the app/Vercel
//                                    env or the browser.
//       B2_KEY_ID, B2_APPLICATION_KEY, B2_BUCKET, B2_ENDPOINT, B2_REGION
import { b2ConfigFromEnv, b2Head, b2List, b2Put } from "./b2-s3.mjs";

const BUCKET = "course-resources";
const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const prefix = args.find((a) => a.startsWith("--prefix="))?.slice("--prefix=".length) ?? "";
const limitArg = args.find((a) => a.startsWith("--limit="))?.slice("--limit=".length);
const limit = limitArg ? Number(limitArg) : Infinity;
if (limitArg && (!Number.isInteger(limit) || limit <= 0)) throw new Error("--limit must be a positive integer");

const supabaseUrl = (process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim().replace(/\/+$/, "");
const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim();
if (!supabaseUrl) throw new Error("Missing env: SUPABASE_URL");
if (!serviceKey) {
  throw new Error(
    "Missing env: SUPABASE_SERVICE_ROLE_KEY (required — private bucket; the publishable/anon key cannot list or download all objects)"
  );
}
const b2 = b2ConfigFromEnv();

const supabaseHeaders = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` };

/** Recursively list the Supabase bucket via the Storage REST API. */
async function listSupabaseObjects(dir) {
  const found = [];
  const pageSize = 1000;
  for (let offset = 0; ; offset += pageSize) {
    const res = await fetch(`${supabaseUrl}/storage/v1/object/list/${BUCKET}`, {
      method: "POST",
      headers: { ...supabaseHeaders, "Content-Type": "application/json" },
      body: JSON.stringify({ prefix: dir, limit: pageSize, offset, sortBy: { column: "name", order: "asc" } }),
    });
    if (!res.ok) throw new Error(`Supabase list prefix=${JSON.stringify(dir)}: HTTP ${res.status} ${(await res.text()).slice(0, 300)}`);
    const rows = await res.json();
    for (const row of rows) {
      const path = dir ? `${dir}/${row.name}` : row.name;
      if (row.id === null) {
        // Folder placeholder — recurse.
        found.push(...(await listSupabaseObjects(path)));
      } else {
        found.push({
          path,
          size: row.metadata?.size ?? null,
          mimeType: row.metadata?.mimetype ?? "application/octet-stream",
        });
      }
    }
    if (rows.length < pageSize) break;
  }
  return found;
}

async function downloadSupabaseObject(path) {
  const encoded = path.split("/").map(encodeURIComponent).join("/");
  const res = await fetch(`${supabaseUrl}/storage/v1/object/${BUCKET}/${encoded}`, { headers: supabaseHeaders });
  if (!res.ok) throw new Error(`Supabase download ${path}: HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

async function main() {
  console.log(`Source: Supabase bucket "${BUCKET}"${prefix ? ` prefix=${prefix}` : ""}`);
  console.log(`Target: B2 bucket "${b2.bucket}" @ ${b2.endpoint}${dryRun ? "  (DRY RUN — nothing will be written)" : ""}`);

  let source = await listSupabaseObjects(prefix.replace(/\/$/, ""));
  // --prefix may name a folder; also honour it as a plain key prefix.
  if (prefix) source = source.filter((o) => o.path.startsWith(prefix));
  const totalBytes = source.reduce((sum, o) => sum + (o.size ?? 0), 0);
  console.log(`Source objects: ${source.length} (${totalBytes} bytes)`);
  const work = source.slice(0, limit);
  if (work.length < source.length) console.log(`--limit: processing first ${work.length} only (verification covers these)`);

  let copied = 0;
  let skipped = 0;
  const failures = [];
  for (const [index, object] of work.entries()) {
    const label = `[${index + 1}/${work.length}] ${object.path}`;
    try {
      const head = await b2Head(b2, object.path);
      if (head.exists && object.size !== null && head.size === object.size) {
        skipped += 1;
        console.log(`${label} — skip (already in B2, ${head.size} bytes)`);
        continue;
      }
      if (dryRun) {
        console.log(`${label} — would copy (${object.size ?? "?"} bytes, ${object.mimeType})`);
        copied += 1;
        continue;
      }
      const bytes = await downloadSupabaseObject(object.path);
      if (object.size !== null && bytes.length !== object.size) {
        throw new Error(`downloaded ${bytes.length} bytes, metadata says ${object.size}`);
      }
      await b2Put(b2, object.path, bytes, object.mimeType);
      const verify = await b2Head(b2, object.path);
      if (!verify.exists || verify.size !== bytes.length) {
        throw new Error(`post-copy HEAD mismatch (exists=${verify.exists}, size=${verify.size}, expected ${bytes.length})`);
      }
      copied += 1;
      console.log(`${label} — copied (${bytes.length} bytes)`);
    } catch (error) {
      failures.push({ path: object.path, message: error instanceof Error ? error.message : String(error) });
      console.error(`${label} — FAILED: ${failures[failures.length - 1].message}`);
    }
  }

  console.log(`\nCopied: ${copied}, skipped (already present): ${skipped}, failed: ${failures.length}`);
  if (failures.length) {
    console.error("Migration INCOMPLETE — fix the failures and re-run (it resumes). Do NOT set B2_MEDIA_ENABLED.");
    process.exit(1);
  }
  if (dryRun) {
    console.log("Dry run complete — no objects written, verification skipped.");
    return;
  }

  // Final verification: list B2 once and compare every processed source
  // object by key + size. Extra B2 keys (backups/, other prefixes) are
  // reported, never deleted.
  const target = new Map((await b2List(b2, prefix)).map((o) => [o.key, o.size]));
  const mismatches = work.filter((o) => target.get(o.path) !== o.size);
  const sourceKeys = new Set(source.map((o) => o.path));
  const extras = [...target.keys()].filter((key) => !sourceKeys.has(key) && !key.startsWith("backups/"));
  console.log(
    `Verification: ${work.length - mismatches.length}/${work.length} objects match by key+size; ` +
      `${extras.length} extra B2 key(s) under prefix (left untouched).`
  );
  if (mismatches.length) {
    for (const o of mismatches) console.error(`  MISMATCH ${o.path}: source=${o.size} b2=${target.get(o.path) ?? "missing"}`);
    console.error("Verification FAILED — do NOT set B2_MEDIA_ENABLED.");
    process.exit(1);
  }
  console.log("Verification OK. Source bucket untouched. Safe to set B2_MEDIA_ENABLED=1 after a spot-check.");
}

main().catch((error) => {
  console.error(`migrate-media-to-b2 failed: ${error instanceof Error ? error.message : error}`);
  process.exit(1);
});
