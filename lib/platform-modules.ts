/**
 * Nurse Academy — platform module toggles, server-side reader.
 *
 * SERVER-ONLY: this module imports `@/lib/supabase/server`, which uses
 * `next/headers` cookies. Never import it from a client component, and
 * never import it from middleware.ts (Edge runtime — see middleware.ts
 * for the separate REST fetch used there).
 *
 * FAIL-OPEN, by design: `getEnabledModules()` NEVER throws and NEVER
 * returns an empty set. If the `platform_modules` table is unreadable
 * for any reason — migration 20261130050000 not applied yet, env vars
 * missing, Supabase unreachable, query error — every module is treated
 * as enabled. A missing config table must not take the site down, and
 * an admin toggle must never lock everyone out because of a read error.
 * A row that exists with `enabled: false` is the ONLY way a module is
 * treated as disabled; a key with no row at all defaults to enabled
 * (matching the admin UI's "افتراضي: مفعّل" for unseeded keys).
 *
 * RLS CAVEAT (read before relying on this live): `platform_modules`
 * has admin-only RLS (`public.is_admin()`), so a signed-in non-admin
 * or anonymous read returns ZERO rows — which this reader treats as
 * "unreadable" and fails open to all-enabled. Until a migration grants
 * public read of just (key, enabled) to anon/authenticated, toggling a
 * module off is only visible to admins (who can read the table); the
 * middleware and the header will keep failing open for everyone else.
 * That follow-up migration is NOT in this batch — no service-role key
 * exists in the repo and none was invented to work around RLS.
 *
 * The result is memoized per request with React `cache()`, so the
 * layout and any page in the same request share one query.
 */
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { MODULE_KEYS, MODULE_LABELS } from "@/lib/platform-modules-keys";
import type { PlatformModuleKey } from "@/lib/platform-modules-keys";

export { MODULE_KEYS, MODULE_LABELS };
export type { PlatformModuleKey };

function allEnabled(): Set<PlatformModuleKey> {
  return new Set(MODULE_KEYS);
}

/** Enabled module keys. Fail-open: any read failure returns all keys. */
export const getEnabledModules = cache(async (): Promise<Set<PlatformModuleKey>> => {
  try {
    const supabase = await createClient();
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
