import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ME_TTL_MS,
  fetchMe,
  hasSupabaseAuthCookie,
  invalidateMeCache,
  isAuthTransition,
  resetMeClientForTests,
  type MeUser
} from "../lib/me-client";

const USER: MeUser = {
  id: "u1",
  displayName: "طالبة",
  email: "student@example.com",
  roles: ["student"],
  preferredLanguage: "ar"
};

function mockFetchUser(user: MeUser | null) {
  return vi.fn(async () => ({
    ok: true,
    status: 200,
    json: async () => ({ user })
  }));
}

beforeEach(() => {
  resetMeClientForTests();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-24T00:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("fetchMe shared cache (audit H5)", () => {
  it("dedupes concurrent callers into one request", async () => {
    const fetchMock = mockFetchUser(USER);
    vi.stubGlobal("fetch", fetchMock);
    const [a, b, c] = await Promise.all([fetchMe(), fetchMe(), fetchMe()]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(a).toEqual(USER);
    expect(b).toEqual(USER);
    expect(c).toEqual(USER);
  });

  it("reuses the cached answer inside the TTL (no refetch per navigation)", async () => {
    const fetchMock = mockFetchUser(USER);
    vi.stubGlobal("fetch", fetchMock);
    await fetchMe();
    vi.advanceTimersByTime(ME_TTL_MS - 1);
    await fetchMe();
    await fetchMe();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("refetches after the TTL expires", async () => {
    const fetchMock = mockFetchUser(USER);
    vi.stubGlobal("fetch", fetchMock);
    await fetchMe();
    vi.advanceTimersByTime(ME_TTL_MS + 1);
    await fetchMe();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("force and invalidate bypass the cache", async () => {
    const fetchMock = mockFetchUser(null);
    vi.stubGlobal("fetch", fetchMock);
    await fetchMe();
    await fetchMe({ force: true });
    invalidateMeCache();
    await fetchMe();
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("does not cache failures: next call retries", async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue({ ok: true, status: 200, json: async () => ({ user: USER }) });
    vi.stubGlobal("fetch", fetchMock);
    await expect(fetchMe()).resolves.toBeNull();
    await expect(fetchMe()).resolves.toEqual(USER);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not cache non-ok responses either", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 500, json: async () => ({}) })
      .mockResolvedValue({ ok: true, status: 200, json: async () => ({ user: null }) });
    vi.stubGlobal("fetch", fetchMock);
    await expect(fetchMe()).resolves.toBeNull();
    await fetchMe();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe("isAuthTransition", () => {
  it("detects leaving auth pages (sign-in/up just completed)", () => {
    expect(isAuthTransition("/login", "/dashboard")).toBe(true);
    expect(isAuthTransition("/signup", "/dashboard")).toBe(true);
    expect(isAuthTransition("/auth/callback", "/dashboard")).toBe(true);
  });

  it("detects arriving at /login (switch account) and sign-out home", () => {
    expect(isAuthTransition("/dashboard", "/login")).toBe(true);
    expect(isAuthTransition("/dashboard", "/")).toBe(true);
    expect(isAuthTransition("/admin", "/")).toBe(true);
  });

  it("ignores ordinary navigation", () => {
    expect(isAuthTransition("/", "/catalog")).toBe(false);
    expect(isAuthTransition("/catalog", "/academies")).toBe(false);
    expect(isAuthTransition("/dashboard", "/dashboard/messages")).toBe(false);
    expect(isAuthTransition(null, "/")).toBe(false);
    expect(isAuthTransition("/login", "/login")).toBe(false);
  });
});

describe("hasSupabaseAuthCookie (Batch 26 guest fast path)", () => {
  it("detects the Supabase auth cookie, including chunked names", () => {
    expect(hasSupabaseAuthCookie("sb-abc-auth-token=xyz")).toBe(true);
    expect(hasSupabaseAuthCookie("other=1; sb-abc-auth-token.0=xyz; sb-abc-auth-token.1=zz")).toBe(true);
  });

  it("is false for guests (no auth cookie)", () => {
    expect(hasSupabaseAuthCookie("")).toBe(false);
    expect(hasSupabaseAuthCookie("theme=light; locale=ar")).toBe(false);
  });
});
