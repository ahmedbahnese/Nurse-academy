/**
 * Nurse Academy — platform module toggles, server-side reader.
 *
 * This module reads `public.platform_modules` with the PUBLIC (cookie-free)
 * anon client, not the SSR client: the table holds only (key, enabled,
 * updated_at) and has a public-read policy (migration
 * 20261130100000_platform_modules_public_read, applied live 2026-11-30),
 * so the anon read returns the same rows for every visitor — including the
 * toggles the admin switched off. Using the SSR client here would call
 * cookies(), which would make the root layout (and every route under it)
 * dynamic; the public client keeps static pages static and the catalog
 * cacheable (Batch 8). Never import this from middleware.ts (Edge
 * runtime — see middleware.ts for the separate REST fetch used there).
 *
 * FAIL-OPEN, by design: `getEnabledModules()` NEVER throws and NEVER
 * returns an empty set. If the `platform_modules` table is unreadable
 * for any reason — migration not applied yet, env vars missing, Supabase
 * unreachable, query error — every module is treated as enabled. A
 * missing config table must not take the site down, and an admin toggle
 * must never lock everyone out because of a read error. A row that
 * exists with `enabled: false` is the ONLY way a module is treated as
 * disabled; a key with no row at all defaults to enabled (matching the
 * admin UI's "افتراضي: مفعّل" for unseeded keys).
 *
 * Writes stay admin-only (platform_modules_admin_manage, unchanged);
 * this reader only ever SELECTs (key, enabled).
 *
 * The result is memoized per request with React `cache()`, so the
 * layout and any page in the same request share one query.
 */
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";
import { MODULE_KEYS, MODULE_LABELS } from "@/lib/platform-modules-keys";
import type { PlatformModuleKey } from "@/lib/platform-modules-keys";

export { MODULE_KEYS, MODULE_LABELS };
export type { PlatformModuleKey };

function allEnabled(): Set<PlatformModuleKey> {
  return new Set(MODULE_KEYS);
}

/**
 * Disabled module keys, cached 60s (Batch 25): the root layout header
 * reads this per dynamic request. The admin toggle revalidates the
 * "platform-modules" tag. Fail-open: [] on any read failure.
 */
const getDisabledModulesCached = unstable_cache(
  async (): Promise<PlatformModuleKey[]> => {
    const enabled = await readEnabledModules();
    return MODULE_KEYS.filter((key) => !enabled.has(key));
  },
  ["disabled-platform-modules"],
  { revalidate: 60, tags: ["platform-modules"] }
);

/** Enabled module keys. Fail-open: any read failure returns all keys. */
async function readEnabledModules(): Promise<Set<PlatformModuleKey>> {
  try {
    const supabase = createPublicClient();
    const { data, error } = await supabase.from("platform_modules").select("key,enabled");
    // Error, no rows, or an empty result (e.g. RLS hiding the table
    // from a non-admin caller) all mean "unreadable" — fail open.
    if (error || !data || data.length === 0) return allEnabled();
    const enabled = new Set<PlatformModuleKey>();
    for (const key of MODULE_KEYS) {
      const row = (data as Array<{ key?: unknown; enabled?: unknown }>).find(
        (item) => item.key === key
      );
      if (!row || row.enabled !== false) enabled.add(key);
    }
    return enabled;
  } catch {
    return allEnabled();
  }
}

export const getEnabledModules = cache(async (): Promise<Set<PlatformModuleKey>> => {
  const disabled = await getDisabledModulesCached();
  return new Set(MODULE_KEYS.filter((key) => !disabled.includes(key)));
});

/** True when the module is enabled — or when the key is unknown (fail open). */
export async function isModuleEnabled(key: string): Promise<boolean> {
  if (!MODULE_KEYS.includes(key as PlatformModuleKey)) return true;
  return (await getEnabledModules()).has(key as PlatformModuleKey);
}

/** Disabled module keys, for the header. Fail-open: [] on any read failure. */
export async function getDisabledModules(): Promise<PlatformModuleKey[]> {
  const enabled = await getEnabledModules();
  return MODULE_KEYS.filter((key) => !enabled.has(key));
}
