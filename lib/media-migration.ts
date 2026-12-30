/**
 * Batch 32 — one-time media migration core (Supabase Storage → B2).
 *
 * Pure orchestration with injected I/O so it is unit-testable without any
 * network or secrets: the route (app/api/admin/media-migration) supplies
 * the real list/download/put/head adapters built from server env.
 *
 * Properties (same contract as scripts/migrate-media-to-b2.mjs):
 *   - Resumable/idempotent: an object already in B2 with the same size is
 *     skipped, so re-running after any interruption continues safely.
 *   - Chunked: one call processes at most `maxObjects` objects and about
 *     `maxBytes` copied bytes, and stops before `deadlineMs`; it returns
 *     `nextCursor` so the caller simply calls again until `done`.
 *   - Verify: compareMigration() matches every source object by key+size
 *     and reports missing/mismatched/extra — extras are reported, never
 *     deleted. The source bucket is NEVER modified or deleted from.
 *   - No secrets here: this module never sees keys, only object metadata
 *     and bytes handed to it by the server adapters.
 */

export type SourceObject = { path: string; size: number | null; mimeType: string };
export type TargetObject = { key: string; size: number };

export type MigrationComparison = {
  sourceCount: number;
  sourceBytes: number;
  targetCount: number;
  targetBytes: number;
  matchedCount: number;
  matchedBytes: number;
  missing: string[];
  mismatched: { path: string; sourceSize: number | null; targetSize: number }[];
  /** B2 keys with no source object (e.g. backups/) — reported, untouched. */
  extraCount: number;
  extraBytes: number;
  complete: boolean;
};

export function compareMigration(source: SourceObject[], target: TargetObject[]): MigrationComparison {
  const targetByKey = new Map(target.map((o) => [o.key, o.size]));
  const sourceKeys = new Set(source.map((o) => o.path));
  const missing: string[] = [];
  const mismatched: MigrationComparison["mismatched"] = [];
  let matchedCount = 0;
  let matchedBytes = 0;
  for (const object of source) {
    const targetSize = targetByKey.get(object.path);
    if (targetSize === undefined) {
      missing.push(object.path);
    } else if (object.size === null || targetSize !== object.size) {
      mismatched.push({ path: object.path, sourceSize: object.size, targetSize });
    } else {
      matchedCount += 1;
      matchedBytes += object.size;
    }
  }
  const extras = target.filter((o) => !sourceKeys.has(o.key));
  return {
    sourceCount: source.length,
    sourceBytes: source.reduce((sum, o) => sum + (o.size ?? 0), 0),
    targetCount: target.length,
    targetBytes: target.reduce((sum, o) => sum + o.size, 0),
    matchedCount,
    matchedBytes,
    missing,
    mismatched,
    extraCount: extras.length,
    extraBytes: extras.reduce((sum, o) => sum + o.size, 0),
    complete: missing.length === 0 && mismatched.length === 0,
  };
}

export type BatchRequest = { cursor: string | null; maxObjects: number; maxBytes: number };

export const DEFAULT_MAX_OBJECTS = 10;
export const DEFAULT_MAX_BYTES = 64 * 1024 * 1024;

/** Clamp caller-supplied batch knobs to timeout/memory-safe ranges. */
export function parseBatchRequest(body: unknown): BatchRequest {
  const record = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const cursor =
    typeof record.cursor === "string" && record.cursor.length > 0 && record.cursor.length <= 500
      ? record.cursor
      : null;
  const clampInt = (value: unknown, fallback: number, min: number, max: number) => {
    const n = typeof value === "number" ? Math.floor(value) : NaN;
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
  };
  return {
    cursor,
    maxObjects: clampInt(record.maxObjects, DEFAULT_MAX_OBJECTS, 1, 50),
    maxBytes: clampInt(record.maxBytes, DEFAULT_MAX_BYTES, 1024 * 1024, 256 * 1024 * 1024),
  };
}

export type MigrationIo = {
  download: (path: string) => Promise<Uint8Array>;
  put: (path: string, bytes: Uint8Array, mimeType: string) => Promise<void>;
  /** Optional post-copy check; returns the stored size or null if absent. */
  headSize?: (path: string) => Promise<number | null>;
};

export type BatchResult = {
  done: boolean;
  nextCursor: string | null;
  processed: number;
  copied: number;
  copiedBytes: number;
  skipped: number;
  failures: { path: string; message: string }[];
  comparison: MigrationComparison;
};

function safeMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.slice(0, 200);
}

/**
 * Copy one chunk. Objects are visited in sorted path order strictly after
 * `cursor`; failures are recorded and the cursor still advances past them
 * (a fresh run from cursor=null retries them, skipping everything already
 * copied). At least one object is always attempted, even if it alone
 * exceeds maxBytes — otherwise a >maxBytes video could never migrate.
 */
export async function runMigrationBatch(
  source: SourceObject[],
  target: TargetObject[],
  request: BatchRequest,
  io: MigrationIo,
  options: { deadlineMs?: number; now?: () => number } = {}
): Promise<BatchResult> {
  const now = options.now ?? Date.now;
  const deadline = options.deadlineMs ?? Number.POSITIVE_INFINITY;
  const sorted = [...source].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const targetByKey = new Map(target.map((o) => [o.key, o.size]));
  const pending = request.cursor ? sorted.filter((o) => o.path > (request.cursor as string)) : sorted;

  let processed = 0;
  let copied = 0;
  let copiedBytes = 0;
  let skipped = 0;
  const failures: BatchResult["failures"] = [];
  let lastProcessedPath: string | null = null;

  for (const object of pending) {
    if (processed >= request.maxObjects) break;
    if (processed > 0 && copiedBytes >= request.maxBytes) break;
    if (processed > 0 && now() >= deadline) break;
    processed += 1;
    lastProcessedPath = object.path;
    const existingSize = targetByKey.get(object.path);
    if (existingSize !== undefined && object.size !== null && existingSize === object.size) {
      skipped += 1;
      continue;
    }
    try {
      const bytes = await io.download(object.path);
      if (object.size !== null && bytes.length !== object.size) {
        throw new Error(`downloaded ${bytes.length} bytes, metadata says ${object.size}`);
      }
      await io.put(object.path, bytes, object.mimeType);
      if (io.headSize) {
        const storedSize = await io.headSize(object.path);
        if (storedSize !== bytes.length) {
          throw new Error(`post-copy size mismatch (stored ${storedSize ?? "missing"}, expected ${bytes.length})`);
        }
      }
      targetByKey.set(object.path, bytes.length);
      copied += 1;
      copiedBytes += bytes.length;
    } catch (error) {
      failures.push({ path: object.path, message: safeMessage(error) });
    }
  }

  const remaining = pending.length - processed;
  const updatedTarget = [...targetByKey.entries()].map(([key, size]) => ({ key, size }));
  return {
    done: remaining === 0,
    nextCursor: remaining === 0 ? null : lastProcessedPath,
    processed,
    copied,
    copiedBytes,
    skipped,
    failures,
    comparison: compareMigration(sorted, updatedTarget),
  };
}
