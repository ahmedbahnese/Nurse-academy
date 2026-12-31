import { describe, expect, it } from "vitest";
import {
  createRateLimiter,
  exceedsStorageBudget,
  formatBytes,
  getFreeTierConfig,
  storageBudgetFor,
  usageLevel,
  usagePercent,
  FREE_TIER_LIMITS,
} from "../lib/free-tier";
import { getNurseAiConfig, isNurseAiEnabled, NurseAiQuotaError } from "../lib/nurse-ai";

describe("free-tier config defaults stay under provider ceilings", () => {
  it("defaults: global AI 200, budget 9GB, upload 50MB, ttl 3600", () => {
    const config = getFreeTierConfig({});
    expect(config.aiGlobalDailyLimit).toBe(200);
    expect(config.storageBudgetBytes).toBeLessThan(FREE_TIER_LIMITS.b2.storageBytes);
    expect(config.maxUploadBytes).toBeLessThanOrEqual(FREE_TIER_LIMITS.supabase.maxUploadBytes);
    expect(config.signedUrlTtlSeconds).toBe(3600);
    expect(config.aiDisabled).toBe(false);
  });

  it("clamps hostile env values", () => {
    const config = getFreeTierConfig({
      FREE_TIER_STORAGE_BUDGET_MB: "999999",
      FREE_TIER_MAX_UPLOAD_MB: "500",
      FREE_TIER_SIGNED_URL_TTL_SECONDS: "999999",
      NURSE_AI_GLOBAL_DAILY_LIMIT: "-5",
    });
    expect(config.storageBudgetBytes).toBeLessThanOrEqual(FREE_TIER_LIMITS.b2.storageBytes);
    expect(config.maxUploadBytes).toBeLessThanOrEqual(FREE_TIER_LIMITS.supabase.maxUploadBytes);
    expect(config.signedUrlTtlSeconds).toBeLessThanOrEqual(3600);
    expect(config.aiGlobalDailyLimit).toBe(200);
  });

  it("kill switches parse", () => {
    const config = getFreeTierConfig({
      FREE_TIER_AI_DISABLED: "1",
      FREE_TIER_UPLOADS_DISABLED: "true",
      FREE_TIER_MEDIA_DISABLED: "yes",
    });
    expect(config.aiDisabled && config.uploadsDisabled && config.mediaDeliveryDisabled).toBe(true);
  });

  it("storage budget tightens to 900MB when B2 is off (Supabase 1GB)", () => {
    const config = getFreeTierConfig({});
    expect(storageBudgetFor(true, config)).toBe(config.storageBudgetBytes);
    expect(storageBudgetFor(false, config)).toBe(900 * 1024 * 1024);
  });
});

describe("usage levels warn at 70 and 90 percent", () => {
  it("boundaries", () => {
    expect(usageLevel(69, 100)).toBe("ok");
    expect(usageLevel(70, 100)).toBe("warn");
    expect(usageLevel(90, 100)).toBe("critical");
    expect(usageLevel(100, 100)).toBe("over");
    expect(usagePercent(1, 4)).toBe(25);
  });

  it("budget check and byte formatting", () => {
    expect(exceedsStorageBudget(900, 101, 1000)).toBe(true);
    expect(exceedsStorageBudget(900, 100, 1000)).toBe(false);
    expect(formatBytes(621.2 * 1024 * 1024)).toContain("MB");
    expect(formatBytes(-1)).toBe("—");
  });
});

describe("rate limiter", () => {
  it("allows max hits then limits, per key", () => {
    const limiter = createRateLimiter(2, 1000);
    expect(limiter.limited("a", 0)).toBe(false);
    expect(limiter.limited("a", 10)).toBe(false);
    expect(limiter.limited("a", 20)).toBe(true);
    expect(limiter.limited("b", 20)).toBe(false);
    expect(limiter.limited("a", 2000)).toBe(false);
  });
});

describe("nurse-ai global cap + kill switch", () => {
  it("config carries global limit and disabled flag", () => {
    expect(getNurseAiConfig({}).globalDailyLimit).toBe(200);
    expect(getNurseAiConfig({ NURSE_AI_GLOBAL_DAILY_LIMIT: "50" }).globalDailyLimit).toBe(50);
    expect(isNurseAiEnabled({ GEMINI_API_KEY: "x", FREE_TIER_AI_DISABLED: "1" })).toBe(false);
    expect(isNurseAiEnabled({ GEMINI_API_KEY: "x" })).toBe(true);
  });

  it("quota error is distinguishable", () => {
    const error = new NurseAiQuotaError("gemini");
    expect(error.name).toBe("NurseAiQuotaError");
  });
});
