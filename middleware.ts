import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";
import { MODULE_KEYS } from "@/lib/platform-modules-keys";
import type { PlatformModuleKey } from "@/lib/platform-modules-keys";

/**
 * Module-toggle enforcement (batch 3).
 *
 * Flow: `updateSession` runs FIRST and is never skipped or reordered —
 * session refresh / cookie handling is exactly as before. Only then, for
 * page (non-API, non-static) requests, a disabled module's routes are
 * REWRITTEN (not redirected — the browser URL is unchanged) to
 * /module-disabled?module=<key>.
 *
 * Why the module list is fetched here by direct REST instead of via
 * `@/lib/supabase/server` / `@/lib/platform-modules.ts`: those import
 * `next/headers` cookies(), which is unavailable in the Edge-runtime
 * middleware and would fail. The REST call below uses only the
 * publishable key from env — the same key the browser client uses.
 * NO service-role key is used: none exists in the repo and none was
 * invented.
 *
 * FAIL-OPEN, by design (same rule as lib/platform-modules.ts): any
 * failure — env missing, table not yet migrated, fetch error, non-OK
 * response, or an EMPTY result — means "all modules enabled". The
 * module map is cached in a module-level variable with a 60s TTL so a
 * Supabase round-trip does not happen on every request.
 *
 * RLS CAVEAT (read before relying on this live): `platform_modules`
 * has admin-only RLS, so an anonymous REST read returns ZERO rows,
 * which fails open to all-enabled. Until a migration grants public
 * read of just (key, enabled), switching a module off cannot take
 * effect for visitors / non-admins through this middleware. That
 * follow-up migration is NOT in this batch.
 *
 * Exemptions: /module-disabled itself (no rewrite loop), /api/* (page
 * routes only — API routes are never guarded here), /login, /signup,
 * /auth/*, and /admin/* — EXCEPT /admin/media, which IS the media
 * module's page. Admin pages stay reachable so an admin can always
 * re-enable a module from /admin/platform.
 */
const MODULES_TTL_MS = 60_000;

let cachedModules: { at: number; enabled: Set<PlatformModuleKey> } | null = null;

async function fetchEnabledModules(): Promise<Set<PlatformModuleKey>> {
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !key) return new Set(MODULE_KEYS);
    const res = await fetch(
      `${url.replace(/\/+$/, "")}/rest/v1/platform_modules?select=key,enabled`,
      {
        headers: { apikey: key, Authorization: `Bearer ${key}` },
        cache: "no-store"
      }
    );
    if (!res.ok) return new Set(MODULE_KEYS);
    const rows = (await res.json()) as Array<{ key?: unknown; enabled?: unknown }>;
    if (!Array.isArray(rows) || rows.length === 0) return new Set(MODULE_KEYS);
    const enabled = new Set<PlatformModuleKey>();
    for (const moduleKey of MODULE_KEYS) {
      const row = rows.find((item) => item.key === moduleKey);
      if (!row || row.enabled !== false) enabled.add(moduleKey);
    }
    return enabled;
  } catch {
    return new Set(MODULE_KEYS);
  }
}

async function getEnabledModulesCached(): Promise<Set<PlatformModuleKey>> {
  const now = Date.now();
  if (cachedModules && now - cachedModules.at < MODULES_TTL_MS) return cachedModules.enabled;
  const enabled = await fetchEnabledModules();
  cachedModules = { at: now, enabled };
  return enabled;
}

/** Module key -> page path prefixes. Exact map (see task brief). */
const MODULE_PATH_PREFIXES: Array<{ key: PlatformModuleKey; prefixes: string[] }> = [
  { key: "courses", prefixes: ["/courses", "/catalog"] },
  { key: "exams", prefixes: ["/exams"] },
  { key: "assignments", prefixes: ["/assignments"] },
  { key: "certificates", prefixes: ["/certificates"] },
  { key: "notifications", prefixes: ["/dashboard/notifications"] },
  { key: "messages", prefixes: ["/dashboard/messages"] },
  { key: "cms", prefixes: ["/cms"] },
  { key: "media", prefixes: ["/admin/media"] },
  { key: "opportunities", prefixes: ["/opportunities"] },
  { key: "nurse_ai", prefixes: ["/nurse-ai"] }
];

function moduleForPath(pathname: string): PlatformModuleKey | null {
  // Assignments also live nested under courses / instructor pages
  // (/courses/[slug]/assignments/[id], /dashboard/instructor/courses/[id]/assignments),
  // so any path containing an /assignments segment belongs to that module.
  if (pathname.includes("/assignments/") || pathname.endsWith("/assignments")) {
    return "assignments";
  }
  for (const { key, prefixes } of MODULE_PATH_PREFIXES) {
    for (const prefix of prefixes) {
      if (pathname === prefix || pathname.startsWith(`${prefix}/`)) return key;
    }
  }
  return null;
}

function isExempt(pathname: string): boolean {
  if (pathname === "/module-disabled" || pathname.startsWith("/module-disabled/")) return true;
  if (pathname === "/api" || pathname.startsWith("/api/")) return true;
  if (pathname === "/login" || pathname.startsWith("/login/")) return true;
  if (pathname === "/signup" || pathname.startsWith("/signup/")) return true;
  if (pathname === "/auth" || pathname.startsWith("/auth/")) return true;
  return false;
}

export async function middleware(request: NextRequest) {
  const response = await updateSession(request);
  const pathname = request.nextUrl.pathname;
  if (isExempt(pathname)) return response;

  const moduleKey = moduleForPath(pathname);
  if (!moduleKey) return response;

  // Admin pages stay reachable so an admin can re-enable a module —
  // except /admin/media, which is the media module's own page.
  if (moduleKey !== "media" && (pathname === "/admin" || pathname.startsWith("/admin/"))) {
    return response;
  }

  const enabled = await getEnabledModulesCached();
  if (enabled.has(moduleKey)) return response;

  const url = request.nextUrl.clone();
  url.pathname = "/module-disabled";
  url.search = "";
  url.searchParams.set("module", moduleKey);
  const rewrite = NextResponse.rewrite(url);
  // Preserve any refreshed session cookies updateSession set on its
  // response; a rewrite response would otherwise drop them.
  for (const cookie of response.cookies.getAll()) {
    rewrite.cookies.set(cookie.name, cookie.value);
  }
  return rewrite;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"
  ]
};
