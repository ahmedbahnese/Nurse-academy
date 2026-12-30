#!/usr/bin/env node
// Weekly encrypted database backup to B2 (Batch 31B).
//
//   node scripts/backup-to-b2.mjs [--dry-run]
//
// Pipeline: pg_dump (DATABASE_URL) -> gzip -> AES-256-GCM encrypt
// (BACKUP_ENCRYPTION_KEY, base64-encoded 32 bytes) -> PUT to
// B2 backups/nurse-academy-<UTC timestamp>.sql.gz.enc -> verify HEAD ->
// prune to the newest BACKUP_KEEP (default 2) backups. Pruning happens
// ONLY after a verified upload, and only ever touches backups/ keys this
// script's naming scheme created.
//
// File format: "NABK1" magic (5B) | IV (12B) | GCM auth tag (16B) |
// ciphertext. Restore: decrypt with the same key, gunzip, psql. The key
// lives only in Ahmed's vault + CI secrets — losing it makes backups
// unopenable, by design. See docs/B2-STORAGE.md for the restore outline.
//
// Env only, fail loudly on anything missing:
//   DATABASE_URL            Postgres connection string (direct/session
//                           pooler URL; pg_dump must be installed and its
//                           major version >= the server's)
//   BACKUP_ENCRYPTION_KEY   base64 32-byte key
//   BACKUP_KEEP             optional, default 2
//   B2_KEY_ID, B2_APPLICATION_KEY, B2_BUCKET, B2_ENDPOINT, B2_REGION
import { spawn } from "node:child_process";
import { createCipheriv, randomBytes } from "node:crypto";
import { gzipSync } from "node:zlib";
import { b2ConfigFromEnv, b2Delete, b2Head, b2List, b2Put } from "./b2-s3.mjs";

const dryRun = process.argv.includes("--dry-run");
const PREFIX = "backups/";
const NAME_PATTERN = /^backups\/nurse-academy-\d{8}T\d{6}Z\.sql\.gz\.enc$/;

const databaseUrl = (process.env.DATABASE_URL ?? "").trim();
if (!databaseUrl) throw new Error("Missing env: DATABASE_URL");
const keyBase64 = (process.env.BACKUP_ENCRYPTION_KEY ?? "").trim();
if (!keyBase64) throw new Error("Missing env: BACKUP_ENCRYPTION_KEY (base64-encoded 32 bytes)");
const key = Buffer.from(keyBase64, "base64");
if (key.length !== 32) throw new Error(`BACKUP_ENCRYPTION_KEY must decode to 32 bytes, got ${key.length}`);
const keep = Number(process.env.BACKUP_KEEP ?? 2);
if (!Number.isInteger(keep) || keep < 1) throw new Error("BACKUP_KEEP must be a positive integer");
const b2 = b2ConfigFromEnv();

function pgDump() {
  return new Promise((resolve, reject) => {
    // Plain SQL, no owner/privileges so it restores into a fresh project.
    // DATABASE_URL is passed as an argument to pg_dump only; it is never
    // logged. stderr is captured for the error message (pg_dump does not
    // echo the connection string there).
    const child = spawn("pg_dump", ["--no-owner", "--no-privileges", databaseUrl], {
      stdio: ["ignore", "pipe", "pipe"],
    });
    const stdout = [];
    let stderr = "";
    child.stdout.on("data", (chunk) => stdout.push(chunk));
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("error", (error) => {
      reject(new Error(`Could not run pg_dump (${error.message}). Install postgresql-client (major >= server).`));
    });
    child.on("close", (code) => {
      if (code !== 0) reject(new Error(`pg_dump exited ${code}: ${stderr.trim().slice(0, 500)}`));
      else resolve(Buffer.concat(stdout));
    });
  });
}

function encrypt(plaintext) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  return Buffer.concat([Buffer.from("NABK1", "utf8"), iv, cipher.getAuthTag(), ciphertext]);
}

async function main() {
  console.log(`Dumping database with pg_dump${dryRun ? " (DRY RUN — no upload, no prune)" : ""}…`);
  const dump = await pgDump();
  if (dump.length === 0) throw new Error("pg_dump produced no output — refusing to back up an empty dump");
  const gzipped = gzipSync(dump, { level: 9 });
  const encrypted = encrypt(gzipped);
  const stamp = new Date().toISOString().replace(/[-:]|\.\d{3}/g, "");
  const path = `${PREFIX}nurse-academy-${stamp}.sql.gz.enc`;
  console.log(`Dump: ${dump.length} bytes -> gzip ${gzipped.length} -> encrypted ${encrypted.length}`);
  if (dryRun) {
    console.log(`Dry run: would upload ${path} to B2 bucket "${b2.bucket}" and keep newest ${keep}.`);
    return;
  }

  await b2Put(b2, path, encrypted, "application/octet-stream");
  const head = await b2Head(b2, path);
  if (!head.exists || head.size !== encrypted.length) {
    throw new Error(`Upload verification failed for ${path} (exists=${head.exists}, size=${head.size}, expected ${encrypted.length}) — old backups NOT pruned`);
  }
  console.log(`Uploaded + verified: ${path} (${head.size} bytes)`);

  // Prune only after the verified upload above. Timestamped names sort
  // chronologically; only this script's own naming scheme is eligible.
  const backups = (await b2List(b2, PREFIX))
    .filter((o) => NAME_PATTERN.test(o.key))
    .sort((a, b) => b.key.localeCompare(a.key));
  const stale = backups.slice(keep);
  for (const object of stale) {
    await b2Delete(b2, object.key);
    console.log(`Pruned old backup: ${object.key}`);
  }
  console.log(`Backups kept: ${Math.min(backups.length, keep)} (newest ${keep}); pruned: ${stale.length}.`);
}

main().catch((error) => {
  console.error(`backup-to-b2 FAILED: ${error instanceof Error ? error.message : error}`);
  process.exit(1);
});
