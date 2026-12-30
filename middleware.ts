import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";
import { MODULE_KEYS } from "@/lib/platform-modules-keys";
import type { PlatformModuleKey } from "@/lib/platform-modules-keys";

/**
 * Module-toggle enforcement (batch 3).
 *
 * Flow: `updateSession` runs FIRST (Batch 31 exception: skipped only
 * for anonymous public ISR GETs with no auth cookie — see
 * isPublicIsrGet below; signed-in requests are exactly as before).
 * Only then, for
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
        cache: "no-store",
        signal: AbortSignal.timeout(1500)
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


/**
 * Soft-404 fix (Batch 22): unknown course/lesson/exam slugs answered
 * HTTP 200 because the sibling loading.tsx streams its skeleton shell
 * (status 200) before generateMetadata/page notFound() can run —
 * verified locally with next start + curl. The existence check must
 * therefore happen BEFORE streaming, here in middleware: a published
 * course slug (and lesson/exam under it) is verified against the anon
 * REST API; a definitely-missing one is rewritten to an unmatched
 * path so Next renders the not-found page with a real 404 status.
 * FAIL-OPEN: any fetch error/timeout/missing env lets the request
 * through (the page still calls notFound() for content). Published
 * slugs are cached 30s; a cache miss does one direct query so a
 * just-published course is never false-404ed.
 */
const COURSE_SLUGS_TTL_MS = 60_000; // Batch 25: was 30s
// Batch 24 hang fix: cache slug->id and per-course lesson slugs so a
// lesson navigation does ZERO REST calls in the common case. Before,
// every /courses/* request (including each navigator prefetch) ran up
// to 3 sequential REST queries with 3s timeouts — opening a course
// fired dozens of prefetches and the whole site appeared locked.
const courseIdCache = new Map<string, { at: number; id: string | null }>();
const lessonSlugsCache = new Map<string, { at: number; slugs: Set<string> }>();
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function restRows(path: string): Promise<Array<Record<string, unknown>> | null> {
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !key) return null;
    const res = await fetch(`${url.replace(/\/+$/, "")}/rest/v1/${path}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      cache: "no-store",
      signal: AbortSignal.timeout(3000)
    });
    if (!res.ok) return null;
    const rows = (await res.json()) as unknown;
    return Array.isArray(rows) ? (rows as Array<Record<string, unknown>>) : null;
  } catch {
    return null;
  }
}

async function publishedCourseId(slug: string): Promise<string | null | "unknown"> {
  const now = Date.now();
  const hit = courseIdCache.get(slug);
  if (hit && now - hit.at < COURSE_SLUGS_TTL_MS) return hit.id;
  const rows = await restRows("courses?select=id,slug&status=eq.published&limit=500");
  if (rows === null) return "unknown";
  for (const row of rows) courseIdCache.set(String(row.slug), { at: now, id: String(row.id) });
  const match = rows.find((row) => String(row.slug) === slug);
  const id = match ? String(match.id) : null;
  courseIdCache.set(slug, { at: now, id });
  return id;
}

async function publishedLessonSlugs(courseId: string): Promise<Set<string> | null> {
  const now = Date.now();
  const hit = lessonSlugsCache.get(courseId);
  if (hit && now - hit.at < COURSE_SLUGS_TTL_MS) return hit.slugs;
  const sections = await restRows(`course_sections?select=id&course_id=eq.${courseId}&limit=500`);
  if (sections === null) return null;
  if (!sections.length) {
    lessonSlugsCache.set(courseId, { at: now, slugs: new Set() });
    return new Set();
  }
  const ids = sections.map((row) => String(row.id)).join(",");
  const lessons = await restRows(
    `course_lessons?select=slug&section_id=in.(${ids})&status=eq.published&limit=1000`
  );
  if (lessons === null) return null;
  const slugs = new Set(lessons.map((row) => String(row.slug)));
  lessonSlugsCache.set(courseId, { at: now, slugs });
  return slugs;
}

/** True when the course path definitely does not exist. */
async function coursePathMissing(pathname: string): Promise<boolean> {
  const parts = pathname.split("/").filter(Boolean).map((part) => {
    try { return decodeURIComponent(part); } catch { return part; }
  });
  if (parts[0] !== "courses" || parts.length < 2) return false;
  const courseId = await publishedCourseId(parts[1]);
  if (courseId === "unknown") return false;
  if (!courseId) return true;
  if (parts.length === 2) return false;
  if (parts[2] === "lessons" && parts[3]) {
    const slugs = await publishedLessonSlugs(courseId);
    return slugs !== null && !slugs.has(parts[3]);
  }
  if (parts[2] === "exams" && parts[3]) {
    if (!UUID_RE.test(parts[3])) return true;
    const exams = await restRows(
      `exams?select=id&id=eq.${parts[3]}&course_id=eq.${courseId}&status=eq.published&limit=1`
    );
    return exams !== null && exams.length === 0;
  }
  return false;
}

/**
 * Batch 31 narrowing: known-public ISR/static GET pages skip
 * updateSession ONLY when the request carries no Supabase auth cookie
 * (sb-*-auth-token, incl. chunked .0/.1 suffixes) — there is no session
 * to refresh, and skipping keeps anonymous ISR hits off the auth path.
 * Any auth cookie present (signed-in user) always runs updateSession
 * exactly as before, so token refresh is never skipped for them.
 * Module-toggle and soft-404 logic below run unchanged either way.
 */
const PUBLIC_ISR_PREFIXES = [
  "/catalog",
  "/academies",
  "/instructors",
  "/opportunities",
  "/cms",
  "/about",
  "/help",
  "/faq",
  "/contact",
  "/privacy",
  "/terms"
];
const AUTH_COOKIE_RE = /^sb-.+-auth-token(\.\d+)?$/;

function isPublicIsrGet(request: NextRequest, pathname: string): boolean {
  if (request.method !== "GET") return false;
  if (pathname !== "/" && !PUBLIC_ISR_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))) {
    return false;
  }
  return !request.cookies.getAll().some((cookie) => AUTH_COOKIE_RE.test(cookie.name));
}

export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const response = isPublicIsrGet(request, pathname)
    ? NextResponse.next()
    : await updateSession(request);
  if (isExempt(pathname)) return response;

  const moduleKey = moduleForPath(pathname);
  if (!moduleKey) return response;

  // Admin pages stay reachable so an admin can re-enable a module —
  // except /admin/media, which is the media module's own page.
  if (moduleKey !== "media" && (pathname === "/admin" || pathname.startsWith("/admin/"))) {
    return response;
  }

  const enabled = await getEnabledModulesCached();
  if (enabled.has(moduleKey)) {
    // Soft-404: only when the courses module is on (a disabled module
    // rewrites to /module-disabled below, unchanged).
    const isPrefetch =
      request.headers.get("next-router-prefetch") === "1" ||
      request.headers.get("purpose") === "prefetch";
    // Batch 26: the soft-404 existence check only matters for a
    // document GET (crawler / direct link — the HTTP status). In-app
    // RSC navigations and server-action POSTs render the not-found
    // UI from the page itself, and making them wait for this check
    // meant a cold cache (up to 3 sequential REST queries, 60s TTL)
    // delayed even the loading skeleton on lesson taps and every
    // checklist tick POST. They skip it entirely.
    const isDocumentGet =
      request.method === "GET" && request.headers.get("rsc") !== "1" && !isPrefetch;
    if (isDocumentGet && pathname.startsWith("/courses/") && (await coursePathMissing(pathname))) {
      const url = request.nextUrl.clone();
      url.pathname = "/not-found";
      url.search = "";
      const rewrite = NextResponse.rewrite(url);
      for (const cookie of response.cookies.getAll()) {
        rewrite.cookies.set(cookie.name, cookie.value);
      }
      return rewrite;
    }
    return response;
  }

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
    "/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|robots.txt|sitemap.xml|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml|json|woff2|mp4|webm|pdf)$).*)"
  ]
};
