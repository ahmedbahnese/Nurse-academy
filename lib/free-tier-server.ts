/**
 * Batch 36 — server-side free-tier enforcement helpers.
 * SERVER-ONLY: may read SUPABASE_SERVICE_ROLE_KEY (already present in
 * Vercel for the media migration) to count exact bucket bytes and the
 * global AI answers today. Without it, estimates fall back to tracked
 * DB rows and are labelled partial — never presented as exact.
 */
import {
  exceedsStorageBudget,
  getFreeTierConfig,
  storageBudgetFor,
  type FreeTierConfig,
} from "@/lib/free-tier";
import { isB2MediaEnabled } from "@/lib/b2-storage";
import { listSourceObjects, migrationConfigStatus } from "@/lib/media-migration-server";
import type { createClient } from "@/lib/supabase/server";

type Env = Record<string, string | undefined>;
type Supabase = Awaited<ReturnType<typeof createClient>>;

export type StorageEstimate = {
  bytes: number;
  objects: number | null;
  /** "bucket" = exact object listing; "tracked" = media_assets rows only. */
  source: "bucket" | "tracked";
};

let bucketCache: { at: number; value: StorageEstimate } | null = null;
const BUCKET_CACHE_MS = 60_000;

export async function estimateStorageBytes(supabase: Supabase, env: Env = process.env): Promise<StorageEstimate> {
  if (migrationConfigStatus(env).sourceConfigured) {
    if (bucketCache && Date.now() - bucketCache.at < BUCKET_CACHE_MS) return bucketCache.value;
    try {
      const objects = await listSourceObjects(env);
      const value: StorageEstimate = {
        bytes: objects.reduce((sum, object) => sum + (object.size ?? 0), 0),
        objects: objects.length,
        source: "bucket",
      };
      bucketCache = { at: Date.now(), value };
      return value;
    } catch {
      // Fall through to tracked rows; the label stays honest.
    }
  }
  const { data } = await supabase.from("media_assets").select("byte_size").limit(10000);
  const rows = data ?? [];
  return {
    bytes: rows.reduce((sum, row) => sum + (typeof row.byte_size === "number" ? row.byte_size : 0), 0),
    objects: rows.length,
    source: "tracked",
  };
}

/** Global successful AI answers today (Cairo day), or null if uncountable. */
export async function globalAiAnswersToday(dayStartIso: string, env: Env = process.env): Promise<number | null> {
  const url = (env.SUPABASE_URL ?? env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim().replace(/\/+$/, "");
  const serviceKey = (env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim();
  if (!url || !serviceKey) return null;
  try {
    const response = await fetch(
      `${url}/rest/v1/ai_messages?select=id&role=eq.assistant&created_at=gte.${encodeURIComponent(dayStartIso)}`,
      {
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          Prefer: "count=exact",
          Range: "0-0",
        },
        cache: "no-store",
      }
    );
    if (!response.ok) return null;
    const range = response.headers.get("content-range") ?? "";
    const total = Number(range.split("/")[1]);
    return Number.isFinite(total) ? total : null;
  } catch {
    return null;
  }
}

export type UploadGuardResult =
  | { ok: true; config: FreeTierConfig }
  | { ok: false; status: number; error: string };

/**
 * Shared upload gate for admin/teacher upload-url routes:
 * kill switch -> per-file size cap -> per-user hourly count ->
 * storage budget (exact bucket bytes when countable).
 */
export async function guardUpload(
  supabase: Supabase,
  userId: string,
  sizeBytes: number,
  env: Env = process.env
): Promise<UploadGuardResult> {
  const config = getFreeTierConfig(env);
  if (config.uploadsDisabled) return { ok: false, status: 503, error: "uploads-disabled" };
  if (sizeBytes > config.maxUploadBytes) return { ok: false, status: 400, error: "file-too-large" };
  // Per-user hourly cap: limiter ceiling is config-driven, so key by
  // user+cap and count with a dedicated check.
  if (uploadCountExceeded(userId, config.uploadsPerUserPerHour)) {
    return { ok: false, status: 429, error: "upload-rate-limit" };
  }
  const estimate = await estimateStorageBytes(supabase, env);
  const budget = storageBudgetFor(isB2MediaEnabled(env), config);
  if (exceedsStorageBudget(estimate.bytes, sizeBytes, budget)) {
    return { ok: false, status: 507, error: "storage-budget" };
  }
  return { ok: true, config };
}

const uploadHits = new Map<string, number[]>();
function uploadCountExceeded(userId: string, maxPerHour: number): boolean {
  const now = Date.now();
  const recent = (uploadHits.get(userId) ?? []).filter((at) => now - at < 60 * 60 * 1000);
  if (recent.length >= maxPerHour) {
    uploadHits.set(userId, recent);
    return true;
  }
  recent.push(now);
  uploadHits.set(userId, recent);
  return false;
}

