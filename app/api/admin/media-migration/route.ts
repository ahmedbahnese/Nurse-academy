import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { compareMigration, parseBatchRequest, runMigrationBatch } from "@/lib/media-migration";
import {
  downloadSourceObject,
  listSourceObjects,
  listTargetObjects,
  migrationConfigStatus,
  putTargetObject,
  targetObjectSize,
} from "@/lib/media-migration-server";

export const dynamic = "force-dynamic";
// Hobby ceiling; each batch also self-limits to ~50s of copying so a
// chunk always answers with progress + nextCursor instead of timing out.
export const maxDuration = 60;

const BATCH_DEADLINE_MS = 50_000;
const LIST_CAP = 50;

// One batch at a time per instance: the admin UI calls sequentially, and
// a double-click / second tab gets a clean 409 instead of two writers
// racing the same objects (puts are idempotent, but egress is not free).
let batchRunning = false;

async function requireAdmin() {
  const user = await getCurrentUser();
  if (!user) return { error: NextResponse.json({ error: "unauthenticated" }, { status: 401 }) };
  // Effective roles: an admin in role-preview is narrowed and blocked.
  if (!user.roles.includes("admin")) {
    return { error: NextResponse.json({ error: "forbidden" }, { status: 403 }) };
  }
  return { user };
}

function cappedComparison(source: Awaited<ReturnType<typeof listSourceObjects>>, target: Awaited<ReturnType<typeof listTargetObjects>>) {
  const comparison = compareMigration(source, target);
  return {
    ...comparison,
    missing: comparison.missing.slice(0, LIST_CAP),
    missingTotal: comparison.missing.length,
    mismatched: comparison.mismatched.slice(0, LIST_CAP),
    mismatchedTotal: comparison.mismatched.length,
  };
}

/**
 * GET /api/admin/media-migration — B2 status + migration progress.
 * Admin-only. Reports config presence (env names only, never values),
 * bucket reachability, object counts/bytes on both sides, and the
 * key+size comparison. Read-only; safe to call any time.
 */
export async function GET() {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const config = migrationConfigStatus();
  let b2Reachable: boolean | null = null;
  let target: Awaited<ReturnType<typeof listTargetObjects>> | null = null;
  if (config.b2Configured) {
    try {
      target = await listTargetObjects();
      b2Reachable = true;
    } catch {
      b2Reachable = false;
    }
  }

  let comparison = null;
  let sourceError = false;
  if (config.sourceConfigured && target) {
    try {
      comparison = cappedComparison(await listSourceObjects(), target);
    } catch {
      sourceError = true;
    }
  }

  const mediaTarget = (target ?? []).filter((o) => !o.key.startsWith("backups/"));
  return NextResponse.json({
    config,
    b2Reachable,
    b2ObjectCount: target ? mediaTarget.length : null,
    b2ObjectBytes: target ? mediaTarget.reduce((sum, o) => sum + o.size, 0) : null,
    b2BackupCount: target ? target.length - mediaTarget.length : null,
    sourceError,
    comparison,
  });
}

/**
 * POST /api/admin/media-migration — copy one chunk (or verify).
 * Body: { cursor?, maxObjects?, maxBytes? } or { mode: "verify" }.
 * Resumable/idempotent: already-copied same-size objects are skipped;
 * call repeatedly with the returned nextCursor until done=true, then
 * verify. The Supabase source is never deleted or modified.
 */
export async function POST(request: Request) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const config = migrationConfigStatus();
  if (!config.b2Configured || !config.sourceConfigured) {
    return NextResponse.json({ error: "not-configured", missing: config.missing }, { status: 503 });
  }

  let body: unknown = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const mode = (body as { mode?: unknown })?.mode;

  let source: Awaited<ReturnType<typeof listSourceObjects>>;
  let target: Awaited<ReturnType<typeof listTargetObjects>>;
  try {
    [source, target] = await Promise.all([listSourceObjects(), listTargetObjects()]);
  } catch {
    return NextResponse.json({ error: "list-failed" }, { status: 502 });
  }

  if (mode === "verify") {
    return NextResponse.json({ comparison: cappedComparison(source, target) });
  }

  if (batchRunning) return NextResponse.json({ error: "already-running" }, { status: 409 });
  batchRunning = true;
  try {
    const result = await runMigrationBatch(source, target, parseBatchRequest(body), {
      download: (path) => downloadSourceObject(path),
      put: (path, bytes, mimeType) => putTargetObject(path, bytes, mimeType),
      headSize: (path) => targetObjectSize(path),
    }, { deadlineMs: Date.now() + BATCH_DEADLINE_MS });
    return NextResponse.json({
      ...result,
      comparison: {
        ...result.comparison,
        missing: result.comparison.missing.slice(0, LIST_CAP),
        missingTotal: result.comparison.missing.length,
        mismatched: result.comparison.mismatched.slice(0, LIST_CAP),
        mismatchedTotal: result.comparison.mismatched.length,
      },
    });
  } finally {
    batchRunning = false;
  }
}
