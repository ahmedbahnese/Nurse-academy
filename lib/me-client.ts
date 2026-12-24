"use client";

// Shared /api/me client (Batch 21, audit H5).
//
// Before this, site-header, announcement-bar, mobile-nav and
// dashboard-controls each fetched /api/me on their own — 3–4 identical
// requests per page, and mobile-nav refetched on EVERY navigation
// (pathname effect dependency). Each request costs auth + profiles +
// roles queries server-side.
//
// Now there is one cached promise for the whole tab:
// - Concurrent callers share the single in-flight request.
// - The result is reused for ME_TTL_MS; navigations inside that window
//   cost no network at all.
// - Auth transitions force a refresh: sign-in/sign-up/sign-out are
//   server actions ending in redirect(), and the root layout (header,
//   bottom nav) stays mounted across them, so a cached guest/signed-in
//   answer would otherwise go stale. useMeUser() watches the pathname
//   and invalidates when leaving an auth page, arriving at /login
//   (switch account), or arriving home from a signed-in area (the
//   sign-out redirect target).
// - Failures resolve to null (fail-open, same as before) but are NOT
//   cached, so the next trigger retries instead of pinning a transient
//   error as "signed out" for the whole TTL.
//
// Adoption (announcement-bar, worker B): replace the local fetch effect
// with `const user = useMeUser();` (undefined = still loading) or call
// fetchMe() directly — both share this cache.

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

export type MeUser = {
  id: string;
  displayName: string;
  email: string;
  roles: string[];
  preferredLanguage: "ar" | "en";
};

/**
 * How long a /api/me answer is reused before the next trigger
 * refetches. Batch 26: 30s → 120s. At 30s, ordinary lesson-to-lesson
 * browsing refetched /api/me (claims + profile + roles server-side)
 * on most navigations, competing with the lesson RSC payload on a
 * weak connection. Auth transitions still force a refresh, so the
 * longer window only delays cosmetic header state (name/language)
 * after a profile edit — never a gate.
 */
export const ME_TTL_MS = 120_000;

/**
 * True when a Supabase auth cookie is present in a cookie string.
 * The SSR auth cookie is JS-readable (httpOnly: false in
 * @supabase/ssr defaults, path "/"), so a guest with no auth cookie
 * is definitively signed out — fetchMe resolves null locally instead
 * of paying a /api/me round-trip on every public page load.
 */
export function hasSupabaseAuthCookie(cookieString: string): boolean {
  return cookieString
    .split(";")
    .some((part) => part.trim().split("=")[0].includes("-auth-token"));
}

function hasAuthCookieInDocument(): boolean {
  try {
    return typeof document !== "undefined" && hasSupabaseAuthCookie(document.cookie);
  } catch {
    return true; // unreadable cookie jar: fall back to asking the server
  }
}

type CacheEntry = { at: number; promise: Promise<MeUser | null> };

let cache: CacheEntry | null = null;
let lastKnown: MeUser | null | undefined = undefined;
const listeners = new Set<(user: MeUser | null) => void>();

function notify(user: MeUser | null) {
  lastKnown = user;
  for (const listener of listeners) listener(user);
}

/** Drop the cached answer; the next fetchMe()/useMeUser() trigger refetches. */
export function invalidateMeCache(): void {
  cache = null;
}

/** Test hook: forget cache, last value and listeners. */
export function resetMeClientForTests(): void {
  cache = null;
  lastKnown = undefined;
  listeners.clear();
}

export function fetchMe(options?: { force?: boolean }): Promise<MeUser | null> {
  // Guest fast path (Batch 26): no auth cookie => signed out, no
  // network. Sign-in sets the cookie before the navigation that
  // triggers the forced refetch, so this never hides a real session.
  if (typeof document !== "undefined" && !hasAuthCookieInDocument()) {
    cache = { at: Date.now(), promise: Promise.resolve(null) };
    if (lastKnown !== null) notify(null);
    return cache.promise;
  }
  const now = Date.now();
  if (!options?.force && cache && now - cache.at < ME_TTL_MS) {
    return cache.promise;
  }
  const entry: CacheEntry = { at: now, promise: Promise.resolve(null) };
  entry.promise = (async () => {
    try {
      const response = await fetch("/api/me", { credentials: "same-origin" });
      if (!response.ok) throw new Error(`api/me ${response.status}`);
      const data = (await response.json()) as { user?: MeUser | null };
      const user = data.user ?? null;
      notify(user);
      return user;
    } catch {
      // Fail-open like the old per-component fetches, but do not pin
      // the failure in the cache: clear our own entry so the next
      // trigger retries. Subscribers keep their last known value.
      if (cache === entry) cache = null;
      // Resolve the loading state as guest (old fail-open behavior),
      // but never downgrade a known signed-in user on a transient error.
      if (lastKnown === undefined) notify(null);
      return null;
    }
  })();
  cache = entry;
  return entry.promise;
}

const AUTH_PATHS = ["/login", "/signup", "/forgot-password"];
const SIGNED_IN_PREFIXES = ["/dashboard", "/admin", "/account"];

function isAuthPath(pathname: string): boolean {
  return AUTH_PATHS.includes(pathname) || pathname.startsWith("/auth/");
}

/**
 * True when a navigation may have crossed a sign-in/sign-out boundary,
 * so the cached /api/me answer must not be trusted.
 */
export function isAuthTransition(from: string | null, to: string): boolean {
  if (!from || from === to) return false;
  if (isAuthPath(from) && !isAuthPath(to)) return true; // just signed in/up
  if (to === "/login") return true; // switch account / signed out to login
  // Sign-out redirects home; a signed-in user clicking home is also
  // re-checked here (the homepage redirect decision needs a fresh answer).
  if (to === "/" && SIGNED_IN_PREFIXES.some((prefix) => from.startsWith(prefix))) return true;
  return false;
}

/**
 * Current user from the shared cache. undefined = first answer still
 * loading (callers keep their pre-fetch UI, as before); null = guest.
 * Re-checks on navigation, but inside the TTL that is a cache hit with
 * no network request.
 */
export function useMeUser(): MeUser | null | undefined {
  const pathname = usePathname();
  const [user, setUser] = useState<MeUser | null | undefined>(lastKnown);
  const previousPathRef = useRef<string | null>(null);

  useEffect(() => {
    const listener = (next: MeUser | null) => setUser(next);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  useEffect(() => {
    const previous = previousPathRef.current;
    previousPathRef.current = pathname;
    void fetchMe({ force: isAuthTransition(previous, pathname) });
  }, [pathname]);

  return user;
}
