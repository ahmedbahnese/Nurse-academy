import { describe, expect, it } from "vitest";
import {
  DEFAULT_SITE_SETTINGS,
  isAnnouncementActive,
  sanitizeColor,
  sanitizeSiteSettings,
  sanitizeUrl,
  sectionStat,
  visibleSorted,
  type HomepageSection
} from "../lib/site-settings";

describe("sanitizeSiteSettings", () => {
  it("returns defaults identical to the pre-CMS site for empty data", () => {
    expect(sanitizeSiteSettings({})).toEqual(DEFAULT_SITE_SETTINGS);
    expect(sanitizeSiteSettings(null)).toEqual(DEFAULT_SITE_SETTINGS);
    expect(sanitizeSiteSettings("junk")).toEqual(DEFAULT_SITE_SETTINGS);
  });

  it("merges partial identity over defaults", () => {
    const settings = sanitizeSiteSettings({ identity: { siteNameAr: "أكاديمية التمريض" } });
    expect(settings.identity.siteNameAr).toBe("أكاديمية التمريض");
    expect(settings.identity.siteNameEn).toBe("Nurse Academy");
    expect(settings.menu).toEqual(DEFAULT_SITE_SETTINGS.menu);
  });

  it("drops unknown keys and unsafe URLs", () => {
    const settings = sanitizeSiteSettings({
      identity: { logoUrl: "javascript:alert(1)", evil: "<script>" },
      menu: [
        { labelAr: "شرير", labelEn: "Evil", url: "javascript:alert(1)", visible: true, order: 1 },
        { labelAr: "الدورات", labelEn: "Courses", url: "/catalog", visible: true, order: 2 },
        { labelAr: "خارجي", labelEn: "External", url: "https://example.com", visible: true, order: 3 },
        { labelAr: "مزدوج", labelEn: "Proto", url: "//evil.example", visible: true, order: 4 }
      ]
    });
    expect(settings.identity.logoUrl).toBe("");
    expect(settings.menu.map((link) => link.url)).toEqual(["/catalog", "https://example.com"]);
  });

  it("caps string lengths and array sizes", () => {
    const settings = sanitizeSiteSettings({
      identity: { siteNameAr: "x".repeat(500) },
      sections: Array.from({ length: 30 }, (_, i) => ({ id: `s${i}`, titleAr: "t" }))
    });
    expect(settings.identity.siteNameAr).toHaveLength(80);
    expect(settings.sections).toHaveLength(12);
  });

  it("validates colors, email, phone, and dates", () => {
    const settings = sanitizeSiteSettings({
      identity: { primaryColor: "red; } body{display:none", accentColor: "#abc" },
      footer: { contactEmail: "not-an-email", contactPhone: "call me maybe" },
      announcement: { enabled: true, textAr: "تنبيه", startsAt: "not-a-date", endsAt: "2027-01-01T00:00:00Z" }
    });
    expect(settings.identity.primaryColor).toBe(DEFAULT_SITE_SETTINGS.identity.primaryColor);
    expect(settings.identity.accentColor).toBe("#abc");
    expect(settings.footer.contactEmail).toBe("");
    expect(settings.footer.contactPhone).toBe("");
    expect(settings.announcement.startsAt).toBe("");
    expect(settings.announcement.endsAt).toBe("2027-01-01T00:00:00.000Z");
  });

  it("keeps SEO indexable default true and respects false", () => {
    const settings = sanitizeSiteSettings({ seo: { catalog: { indexable: false, titleAr: "دورات" } } });
    expect(settings.seo.catalog.indexable).toBe(false);
    expect(settings.seo.catalog.titleAr).toBe("دورات");
    expect(settings.seo.home.indexable).toBe(true);
  });
});

describe("sanitizeUrl / sanitizeColor", () => {
  it("allows internal paths and http(s) only", () => {
    expect(sanitizeUrl("/catalog?q=abg")).toBe("/catalog?q=abg");
    expect(sanitizeUrl("https://example.com/x")).toBe("https://example.com/x");
    expect(sanitizeUrl("data:text/html,hi")).toBe("");
    expect(sanitizeUrl("/\\evil")).toBe("");
    expect(sanitizeUrl(42)).toBe("");
  });

  it("allows hex colors only", () => {
    expect(sanitizeColor("#7655A8", "#000")).toBe("#7655A8");
    expect(sanitizeColor("rgb(1,2,3)", "#000")).toBe("#000");
  });
});

describe("announcement window", () => {
  const base = { ...DEFAULT_SITE_SETTINGS.announcement, enabled: true, textAr: "إعلان" };
  const now = new Date("2026-12-19T12:00:00Z");

  it("shows when enabled with text and no window", () => {
    expect(isAnnouncementActive(base, now)).toBe(true);
  });

  it("hides when disabled or textless", () => {
    expect(isAnnouncementActive({ ...base, enabled: false }, now)).toBe(false);
    expect(isAnnouncementActive({ ...base, textAr: "", textEn: "" }, now)).toBe(false);
  });

  it("respects start and end", () => {
    expect(isAnnouncementActive({ ...base, startsAt: "2026-12-20T00:00:00Z" }, now)).toBe(false);
    expect(isAnnouncementActive({ ...base, endsAt: "2026-12-18T00:00:00Z" }, now)).toBe(false);
    expect(
      isAnnouncementActive(
        { ...base, startsAt: "2026-12-19T00:00:00Z", endsAt: "2026-12-20T00:00:00Z" },
        now
      )
    ).toBe(true);
  });
});

describe("stat source rule", () => {
  const section = (patch: Partial<HomepageSection>): HomepageSection => ({
    id: "s1", type: "cards", titleAr: "", titleEn: "", bodyAr: "", bodyEn: "",
    imageUrl: "", linkLabelAr: "", linkLabelEn: "", linkUrl: "",
    visible: true, order: 1,
    statValue: "", statLabelAr: "", statLabelEn: "", statSourceUrl: "",
    ...patch
  });

  it("renders only with value AND source", () => {
    expect(sectionStat(section({ statValue: "95%" }))).toBeNull();
    expect(sectionStat(section({ statSourceUrl: "https://example.com" }))).toBeNull();
    expect(sectionStat(section({ statValue: "95%", statSourceUrl: "https://example.com" })))
      .toEqual({ value: "95%", sourceUrl: "https://example.com" });
  });

  it("sanitizer strips an unsafe stat source, so the stat cannot render", () => {
    const settings = sanitizeSiteSettings({
      sections: [{ id: "s1", statValue: "100%", statSourceUrl: "javascript:alert(1)" }]
    });
    expect(sectionStat(settings.sections[0])).toBeNull();
  });
});

describe("visibleSorted", () => {
  it("filters hidden and sorts by order", () => {
    const items = [
      { visible: true, order: 3, id: "c" },
      { visible: false, order: 1, id: "a" },
      { visible: true, order: 2, id: "b" }
    ];
    expect(visibleSorted(items).map((item) => item.id)).toEqual(["b", "c"]);
  });
});
