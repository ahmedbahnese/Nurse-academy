/**
 * Batch 36 — free-tier usage guardrails (Ahmed: «حدود استخدام لعدم تعدي
 * الحد الاقصي للحد المجاني لكل الخدمات»).
 *
 * One place for every free-plan ceiling the app can respect in code:
 * Vercel Hobby, Supabase Free, Backblaze B2 free, Gemini/Groq free.
 * Pure + env-configurable so it is unit-testable; server routes import
 * the caps, the admin control page renders estimates vs these limits.
 *
 * Honesty rules:
 *  - Numbers here are the providers' published free ceilings (audit
 *    2026-12-30) or OUR OWN stricter caps below them — never a claim of
 *    exact live provider usage. Exact usage lives only in each
 *    provider dashboard (links in FREE_TIER_DASHBOARDS).
 *  - Caps fail CLOSED for spending (uploads/AI stop) but never break
 *    reading existing content.
 *  - Kill switches let Ahmed stop a costly surface instantly from
 *    Vercel env without a deploy of new code (redeploy still needed
 *    for env to apply, as with every Vercel env change).
 */

type Env = Record<string, string | undefined>;

const GB = 1024 * 1024 * 1024;
const MB = 1024 * 1024;

export const FREE_TIER_LIMITS = {
  vercel: {
    transferBytesPerMonth: 100 * GB,
    functionInvocationsPerMonth: 1_000_000,
    cdnRequestsPerMonth: 1_000_000,
    functionBodyBytes: 4.5 * MB,
  },
  supabase: {
    databaseBytes: 500 * MB,
    storageBytes: 1 * GB,
    egressBytesPerMonth: 5 * GB,
    cachedEgressBytesPerMonth: 5 * GB,
    monthlyActiveUsers: 50_000,
    authEmailsPerHour: 2,
    maxUploadBytes: 50 * MB,
  },
  b2: {
    storageBytes: 10 * GB,
    // Free egress = 3x average stored bytes; at ~0.62GB stored that is
    // ~1.9GB/mo. Computed from live stored bytes on the admin card.
    egressMultiplier: 3,
  },
  ai: {
    // Our own caps, deliberately below provider free quotas (which vary
    // by model/account and change without notice).
    perUserDailyAnswers: 20,
    globalDailyAnswers: 200,
  },
} as const;

export const FREE_TIER_DASHBOARDS = [
  { key: "vercel", labelAr: "Vercel — الاستهلاك", labelEn: "Vercel usage", url: "https://vercel.com/dashboard/usage" },
  { key: "supabase", labelAr: "Supabase — الاستهلاك", labelEn: "Supabase usage", url: "https://supabase.com/dashboard/project/ujjdrcmdeefwpvfvytbb/settings/billing/usage" },
  { key: "b2", labelAr: "Backblaze B2 — الاستهلاك", labelEn: "Backblaze B2 usage", url: "https://secure.backblaze.com/b2_buckets.htm" },
  { key: "gemini", labelAr: "Gemini — الحصة المجانية", labelEn: "Gemini free quota", url: "https://aistudio.google.com/usage" },
  { key: "groq", labelAr: "Groq — الحصة المجانية", labelEn: "Groq free quota", url: "https://console.groq.com/settings/limits" },
] as const;

function clean(value: string | undefined): string {
  return (value ?? "").trim();
}

function envInt(env: Env, name: string, fallback: number, min: number, max: number): number {
  const parsed = Number(clean(env[name]));
  return Number.isInteger(parsed) && parsed >= min && parsed <= max ? parsed : fallback;
}

function envFlag(env: Env, name: string): boolean {
  const value = clean(env[name]).toLowerCase();
  return value === "1" || value === "true" || value === "yes" || value === "on";
}

export type FreeTierConfig = {
  /** Stop Nurse AI entirely (503, honest disconnected-style state). */
  aiDisabled: boolean;
  /** Stop issuing upload URLs (admin + teacher). Reading unaffected. */
  uploadsDisabled: boolean;
  /** Stop issuing new signed media URLs (emergency egress brake). */
  mediaDeliveryDisabled: boolean;
  aiGlobalDailyLimit: number;
  /** Hard ceiling for tracked stored bytes before uploads stop. */
  storageBudgetBytes: number;
  /** Per-file upload cap (never above Supabase free 50MB). */
  maxUploadBytes: number;
  /** Upload URLs issued per user per hour (admin/teacher). */
  uploadsPerUserPerHour: number;
  /** Signed media URL lifetime, bounded 60..3600s. */
  signedUrlTtlSeconds: number;
};

export function getFreeTierConfig(env: Env = process.env): FreeTierConfig {
  return {
    aiDisabled: envFlag(env, "FREE_TIER_AI_DISABLED") || envFlag(env, "NURSE_AI_DISABLED"),
    uploadsDisabled: envFlag(env, "FREE_TIER_UPLOADS_DISABLED"),
    mediaDeliveryDisabled: envFlag(env, "FREE_TIER_MEDIA_DISABLED"),
    aiGlobalDailyLimit: envInt(env, "NURSE_AI_GLOBAL_DAILY_LIMIT", FREE_TIER_LIMITS.ai.globalDailyAnswers, 1, 5000),
    // Default budget: 9GB — under B2 free 10GB with headroom. When B2 is
    // off, uploads land in Supabase (1GB) and the tighter ceiling below
    // applies via storageBudgetFor().
    storageBudgetBytes: envInt(env, "FREE_TIER_STORAGE_BUDGET_MB", 9 * 1024, 100, 10 * 1024) * MB,
    maxUploadBytes: Math.min(
      envInt(env, "FREE_TIER_MAX_UPLOAD_MB", 50, 1, 50) * MB,
      FREE_TIER_LIMITS.supabase.maxUploadBytes
    ),
    uploadsPerUserPerHour: envInt(env, "FREE_TIER_UPLOADS_PER_HOUR", 30, 1, 500),
    signedUrlTtlSeconds: envInt(env, "FREE_TIER_SIGNED_URL_TTL_SECONDS", 3600, 60, 3600),
  };
}

/**
 * Effective storage budget for the active backend: B2 serving on ->
 * B2 budget (<=10GB free); off -> uploads go to Supabase, so cap at
 * 900MB of its 1GB free storage.
 */
export function storageBudgetFor(b2Enabled: boolean, config: FreeTierConfig): number {
  return b2Enabled ? config.storageBudgetBytes : Math.min(config.storageBudgetBytes, 900 * MB);
}

export type UsageLevel = "ok" | "warn" | "critical" | "over";

/** 70% warn, 90% critical, >=100% over. Unknown usage -> "ok" is wrong;
 *  callers pass null and render "—" instead of a level. */
export function usageLevel(used: number, limit: number): UsageLevel {
  if (limit <= 0) return "over";
  const ratio = used / limit;
  if (ratio >= 1) return "over";
  if (ratio >= 0.9) return "critical";
  if (ratio >= 0.7) return "warn";
  return "ok";
}

export function usagePercent(used: number, limit: number): number {
  if (limit <= 0) return 100;
  return Math.min(999, Math.round((used / limit) * 1000) / 10);
}

/** Would storing `incomingBytes` on top of `currentBytes` break budget? */
export function exceedsStorageBudget(currentBytes: number, incomingBytes: number, budgetBytes: number): boolean {
  return currentBytes + incomingBytes > budgetBytes;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "—";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let unit = units[0];
  for (let i = 1; i < units.length && value >= 1024; i += 1) {
    value /= 1024;
    unit = units[i];
  }
  return `${value >= 100 ? Math.round(value) : Math.round(value * 10) / 10} ${unit}`;
}

/**
 * In-memory sliding-window rate limiter (per serverless instance).
 * Same honest caveat as the contact throttle: a speed bump against
 * naive flooding/quota burn, not a distributed limiter. The hard caps
 * (daily AI, storage budget) are counted from the database instead.
 */
export function createRateLimiter(maxHits: number, windowMs: number) {
  const hits = new Map<string, number[]>();
  return {
    /** True when the key is over the limit (hit NOT recorded). */
    limited(key: string, now: number = Date.now()): boolean {
      const recent = (hits.get(key) ?? []).filter((at) => now - at < windowMs);
      if (recent.length >= maxHits) {
        hits.set(key, recent);
        return true;
      }
      recent.push(now);
      hits.set(key, recent);
      return false;
    },
    reset(): void {
      hits.clear();
    },
  };
}
