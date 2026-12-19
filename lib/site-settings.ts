// Website CMS settings (Batch 19) — one jsonb document in
// public.site_settings, two rows: 'draft' (admin-only) and 'published'
// (public read via RLS). The site renders ONLY the published row, merged
// over the defaults below, so data={} reproduces the pre-CMS site exactly.
//
// Safety rules enforced here on every read AND every save:
// - URLs: internal paths (/...) or http(s) only — no javascript:, data:,
//   protocol-relative //, or backslash tricks.
// - Colors: hex only (#rgb / #rrggbb).
// - Every string length-capped; arrays count-capped; unknown keys dropped.
// - A homepage stat/claim renders only with a value AND a source URL
//   (Ahmed's rule: no unverified numbers), linked to that source.

import { cache } from "react";
import type { Metadata } from "next";
import { createPublicClient } from "./supabase/public";
import { createSeoMetadata } from "./seo";

export type CmsLink = { labelAr: string; labelEn: string; url: string; visible: boolean; order: number };

export type HomepageSectionType = "hero" | "features" | "cards" | "text" | "cta";

export type HomepageSection = {
  id: string;
  type: HomepageSectionType;
  titleAr: string;
  titleEn: string;
  bodyAr: string;
  bodyEn: string;
  imageUrl: string;
  linkLabelAr: string;
  linkLabelEn: string;
  linkUrl: string;
  visible: boolean;
  order: number;
  /** Optional stat/claim. Renders ONLY when statValue and a valid
   *  statSourceUrl are both present; the value links to the source. */
  statValue: string;
  statLabelAr: string;
  statLabelEn: string;
  statSourceUrl: string;
};

export type SeoPageKey =
  | "home" | "catalog" | "academies" | "instructors" | "about"
  | "help" | "faq" | "contact" | "privacy" | "terms";

export type SeoPageSettings = {
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
  ogImage: string;
  indexable: boolean;
};

export const SEO_PAGE_KEYS: SeoPageKey[] = [
  "home", "catalog", "academies", "instructors", "about",
  "help", "faq", "contact", "privacy", "terms"
];

export type SiteSettings = {
  identity: {
    siteNameAr: string;
    siteNameEn: string;
    taglineAr: string;
    taglineEn: string;
    logoUrl: string;
    iconUrl: string;
    primaryColor: string;
    accentColor: string;
  };
  hero: {
    eyebrowAr: string;
    eyebrowEn: string;
    titleAr: string;
    titleEn: string;
    bodyAr: string;
    bodyEn: string;
    primaryLabelAr: string;
    primaryLabelEn: string;
    primaryUrl: string;
    secondaryLabelAr: string;
    secondaryLabelEn: string;
    secondaryUrl: string;
    imageUrl: string;
  };
  sections: HomepageSection[];
  menu: CmsLink[];
  footer: {
    aboutAr: string;
    aboutEn: string;
    noteAr: string;
    noteEn: string;
    links: CmsLink[];
    legalLinks: CmsLink[];
    contactEmail: string;
    contactPhone: string;
    socials: {
      facebook: string;
      youtube: string;
      instagram: string;
      x: string;
      linkedin: string;
      whatsapp: string;
    };
  };
  seo: Record<SeoPageKey, SeoPageSettings>;
  announcement: {
    enabled: boolean;
    textAr: string;
    textEn: string;
    level: "info" | "warning" | "urgent";
    linkUrl: string;
    linkLabelAr: string;
    linkLabelEn: string;
    audience: "all" | "guests" | "students";
    startsAt: string;
    endsAt: string;
  };
  notifications: {
    welcomeAr: string;
    welcomeEn: string;
    enrollmentAr: string;
    enrollmentEn: string;
    examPassedAr: string;
    examPassedEn: string;
    certificateAr: string;
    certificateEn: string;
  };
};

const emptySeo = (): SeoPageSettings => ({
  titleAr: "", titleEn: "", descriptionAr: "", descriptionEn: "", ogImage: "", indexable: true
});

/** Defaults = the site exactly as it was before the CMS (Batch 18). */
export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  identity: {
    siteNameAr: "Nurse Academy",
    siteNameEn: "Nurse Academy",
    taglineAr: "LEARN · CARE · EXCEL",
    taglineEn: "LEARN · CARE · EXCEL",
    logoUrl: "",
    iconUrl: "",
    primaryColor: "#7655A8",
    accentColor: "#9879C7"
  },
  hero: {
    eyebrowAr: "تعليم تمريضي موثوق وواضح",
    eyebrowEn: "Clear, trusted nursing education",
    titleAr: "مساحة تعليمية تساعدك على مواصلة التعلّم",
    titleEn: "A focused space for continuing your learning",
    bodyAr: "استكشف الدورات المنشورة في Nurse Academy وتابع تعلّمك من حسابك الشخصي.",
    bodyEn: "Explore courses actually published in Nurse Academy and continue learning from your account.",
    primaryLabelAr: "استكشف الدورات",
    primaryLabelEn: "Explore courses",
    primaryUrl: "/catalog",
    secondaryLabelAr: "دخول حسابك",
    secondaryLabelEn: "Sign in",
    secondaryUrl: "/login",
    imageUrl: ""
  },
  sections: [],
  menu: [
    { labelAr: "الدورات", labelEn: "Courses", url: "/catalog", visible: true, order: 1 },
    { labelAr: "الأكاديميات", labelEn: "Academies", url: "/academies", visible: true, order: 2 },
    { labelAr: "المدرسون", labelEn: "Instructors", url: "/instructors", visible: true, order: 3 }
  ],
  footer: {
    aboutAr: "منصة تعليمية لمتابعة دورات التمريض المنشورة.",
    aboutEn: "A learning platform for published nursing courses.",
    noteAr: "لا تظهر إلا الدورات والملفات العامة المنشورة فعليًا والمصرح بعرضها.",
    noteEn: "Only actually published courses and public profiles authorized for display are shown.",
    links: [
      { labelAr: "الدورات", labelEn: "Courses", url: "/catalog", visible: true, order: 1 },
      { labelAr: "الأكاديميات", labelEn: "Academies", url: "/academies", visible: true, order: 2 },
      { labelAr: "المدرسون", labelEn: "Instructors", url: "/instructors", visible: true, order: 3 },
      { labelAr: "عن المنصة", labelEn: "About", url: "/about", visible: true, order: 4 },
      { labelAr: "المساعدة", labelEn: "Help", url: "/help", visible: true, order: 5 },
      { labelAr: "الأسئلة الشائعة", labelEn: "FAQ", url: "/faq", visible: true, order: 6 },
      { labelAr: "تواصل معنا", labelEn: "Contact", url: "/contact", visible: true, order: 7 }
    ],
    legalLinks: [
      { labelAr: "الخصوصية", labelEn: "Privacy", url: "/privacy", visible: true, order: 1 },
      { labelAr: "الشروط", labelEn: "Terms", url: "/terms", visible: true, order: 2 }
    ],
    contactEmail: "",
    contactPhone: "",
    socials: { facebook: "", youtube: "", instagram: "", x: "", linkedin: "", whatsapp: "" }
  },
  seo: {
    home: emptySeo(), catalog: emptySeo(), academies: emptySeo(), instructors: emptySeo(),
    about: emptySeo(), help: emptySeo(), faq: emptySeo(), contact: emptySeo(),
    privacy: emptySeo(), terms: emptySeo()
  },
  announcement: {
    enabled: false, textAr: "", textEn: "", level: "info",
    linkUrl: "", linkLabelAr: "", linkLabelEn: "",
    audience: "all", startsAt: "", endsAt: ""
  },
  notifications: {
    welcomeAr: "", welcomeEn: "", enrollmentAr: "", enrollmentEn: "",
    examPassedAr: "", examPassedEn: "", certificateAr: "", certificateEn: ""
  }
};

// ---------- sanitization ----------

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function str(value: unknown, max: number, fallback = ""): string {
  return typeof value === "string" ? value.trim().slice(0, max) : fallback;
}

/** Internal path or http(s) URL only; anything else becomes "". */
export function sanitizeUrl(value: unknown, max = 500): string {
  if (typeof value !== "string") return "";
  const url = value.trim().slice(0, max);
  if (!url || /[\s\\]/.test(url)) return "";
  if (url.startsWith("/") && !url.startsWith("//")) return url;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? url : "";
  } catch {
    return "";
  }
}

export function sanitizeColor(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback;
  const color = value.trim();
  return /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(color) ? color : fallback;
}

function sanitizeEmail(value: unknown): string {
  const email = str(value, 160);
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : "";
}

function sanitizePhone(value: unknown): string {
  const phone = str(value, 32);
  return /^[+()\-.\s\d]{5,32}$/.test(phone) ? phone : "";
}

function sanitizeDateTime(value: unknown): string {
  const raw = str(value, 40);
  if (!raw) return "";
  const time = Date.parse(raw);
  return Number.isNaN(time) ? "" : new Date(time).toISOString();
}

function order(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(-999, Math.min(999, Math.round(value)))
    : fallback;
}

function sanitizeLinks(value: unknown, fallback: CmsLink[], cap: number): CmsLink[] {
  if (!Array.isArray(value)) return structuredClone(fallback);
  return value.slice(0, cap).filter(isRecord).map((item, index) => ({
    labelAr: str(item.labelAr, 80),
    labelEn: str(item.labelEn, 80),
    url: sanitizeUrl(item.url),
    visible: item.visible !== false,
    order: order(item.order, index + 1)
  })).filter((link) => link.url && (link.labelAr || link.labelEn));
}

const SECTION_TYPES: HomepageSectionType[] = ["hero", "features", "cards", "text", "cta"];

function sanitizeSections(value: unknown): HomepageSection[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 12).filter(isRecord).map((item, index) => ({
    id: str(item.id, 64) || `section-${index + 1}`,
    type: SECTION_TYPES.includes(item.type as HomepageSectionType)
      ? (item.type as HomepageSectionType) : "text",
    titleAr: str(item.titleAr, 160),
    titleEn: str(item.titleEn, 160),
    bodyAr: str(item.bodyAr, 2000),
    bodyEn: str(item.bodyEn, 2000),
    imageUrl: sanitizeUrl(item.imageUrl),
    linkLabelAr: str(item.linkLabelAr, 80),
    linkLabelEn: str(item.linkLabelEn, 80),
    linkUrl: sanitizeUrl(item.linkUrl),
    visible: item.visible !== false,
    order: order(item.order, index + 1),
    statValue: str(item.statValue, 40),
    statLabelAr: str(item.statLabelAr, 120),
    statLabelEn: str(item.statLabelEn, 120),
    statSourceUrl: sanitizeUrl(item.statSourceUrl)
  }));
}

/** Merge stored jsonb over defaults, dropping anything unknown/unsafe. */
export function sanitizeSiteSettings(raw: unknown): SiteSettings {
  const d = DEFAULT_SITE_SETTINGS;
  if (!isRecord(raw)) return structuredClone(d);
  const identity = isRecord(raw.identity) ? raw.identity : {};
  const hero = isRecord(raw.hero) ? raw.hero : {};
  const footer = isRecord(raw.footer) ? raw.footer : {};
  const socials = isRecord(footer.socials) ? footer.socials : {};
  const seoRaw = isRecord(raw.seo) ? raw.seo : {};
  const announcement = isRecord(raw.announcement) ? raw.announcement : {};
  const notifications = isRecord(raw.notifications) ? raw.notifications : {};

  const seo = {} as Record<SeoPageKey, SeoPageSettings>;
  for (const key of SEO_PAGE_KEYS) {
    const page = isRecord(seoRaw[key]) ? (seoRaw[key] as Record<string, unknown>) : {};
    seo[key] = {
      titleAr: str(page.titleAr, 120),
      titleEn: str(page.titleEn, 120),
      descriptionAr: str(page.descriptionAr, 300),
      descriptionEn: str(page.descriptionEn, 300),
      ogImage: sanitizeUrl(page.ogImage),
      indexable: page.indexable !== false
    };
  }

  return {
    identity: {
      siteNameAr: str(identity.siteNameAr, 80, d.identity.siteNameAr) || d.identity.siteNameAr,
      siteNameEn: str(identity.siteNameEn, 80, d.identity.siteNameEn) || d.identity.siteNameEn,
      taglineAr: str(identity.taglineAr, 80, d.identity.taglineAr),
      taglineEn: str(identity.taglineEn, 80, d.identity.taglineEn),
      logoUrl: sanitizeUrl(identity.logoUrl),
      iconUrl: sanitizeUrl(identity.iconUrl),
      primaryColor: sanitizeColor(identity.primaryColor, d.identity.primaryColor),
      accentColor: sanitizeColor(identity.accentColor, d.identity.accentColor)
    },
    hero: {
      eyebrowAr: str(hero.eyebrowAr, 120, d.hero.eyebrowAr),
      eyebrowEn: str(hero.eyebrowEn, 120, d.hero.eyebrowEn),
      titleAr: str(hero.titleAr, 200, d.hero.titleAr) || d.hero.titleAr,
      titleEn: str(hero.titleEn, 200, d.hero.titleEn) || d.hero.titleEn,
      bodyAr: str(hero.bodyAr, 600, d.hero.bodyAr),
      bodyEn: str(hero.bodyEn, 600, d.hero.bodyEn),
      primaryLabelAr: str(hero.primaryLabelAr, 80, d.hero.primaryLabelAr),
      primaryLabelEn: str(hero.primaryLabelEn, 80, d.hero.primaryLabelEn),
      primaryUrl: sanitizeUrl(hero.primaryUrl) || d.hero.primaryUrl,
      secondaryLabelAr: str(hero.secondaryLabelAr, 80, d.hero.secondaryLabelAr),
      secondaryLabelEn: str(hero.secondaryLabelEn, 80, d.hero.secondaryLabelEn),
      secondaryUrl: sanitizeUrl(hero.secondaryUrl) || d.hero.secondaryUrl,
      imageUrl: sanitizeUrl(hero.imageUrl)
    },
    sections: sanitizeSections(raw.sections),
    menu: sanitizeLinks(raw.menu, d.menu, 12),
    footer: {
      aboutAr: str(footer.aboutAr, 400, d.footer.aboutAr),
      aboutEn: str(footer.aboutEn, 400, d.footer.aboutEn),
      noteAr: str(footer.noteAr, 400, d.footer.noteAr),
      noteEn: str(footer.noteEn, 400, d.footer.noteEn),
      links: sanitizeLinks(footer.links, d.footer.links, 16),
      legalLinks: sanitizeLinks(footer.legalLinks, d.footer.legalLinks, 8),
      contactEmail: sanitizeEmail(footer.contactEmail),
      contactPhone: sanitizePhone(footer.contactPhone),
      socials: {
        facebook: sanitizeUrl(socials.facebook),
        youtube: sanitizeUrl(socials.youtube),
        instagram: sanitizeUrl(socials.instagram),
        x: sanitizeUrl(socials.x),
        linkedin: sanitizeUrl(socials.linkedin),
        whatsapp: sanitizeUrl(socials.whatsapp)
      }
    },
    seo,
    announcement: {
      enabled: announcement.enabled === true,
      textAr: str(announcement.textAr, 300),
      textEn: str(announcement.textEn, 300),
      level: ["info", "warning", "urgent"].includes(announcement.level as string)
        ? (announcement.level as SiteSettings["announcement"]["level"]) : "info",
      linkUrl: sanitizeUrl(announcement.linkUrl),
      linkLabelAr: str(announcement.linkLabelAr, 80),
      linkLabelEn: str(announcement.linkLabelEn, 80),
      audience: ["all", "guests", "students"].includes(announcement.audience as string)
        ? (announcement.audience as SiteSettings["announcement"]["audience"]) : "all",
      startsAt: sanitizeDateTime(announcement.startsAt),
      endsAt: sanitizeDateTime(announcement.endsAt)
    },
    notifications: {
      welcomeAr: str(notifications.welcomeAr, 500),
      welcomeEn: str(notifications.welcomeEn, 500),
      enrollmentAr: str(notifications.enrollmentAr, 500),
      enrollmentEn: str(notifications.enrollmentEn, 500),
      examPassedAr: str(notifications.examPassedAr, 500),
      examPassedEn: str(notifications.examPassedEn, 500),
      certificateAr: str(notifications.certificateAr, 500),
      certificateEn: str(notifications.certificateEn, 500)
    }
  };
}

// ---------- derived rules (shared by site + tests) ----------

export function visibleSorted<T extends { visible: boolean; order: number }>(items: T[]): T[] {
  return items.filter((item) => item.visible).sort((a, b) => a.order - b.order);
}

/** Announcement shows only when enabled, has text, and now is in window. */
export function isAnnouncementActive(
  announcement: SiteSettings["announcement"],
  now: Date = new Date()
): boolean {
  if (!announcement.enabled || (!announcement.textAr && !announcement.textEn)) return false;
  const time = now.getTime();
  if (announcement.startsAt && time < Date.parse(announcement.startsAt)) return false;
  if (announcement.endsAt && time > Date.parse(announcement.endsAt)) return false;
  return true;
}

/** A stat renders only with a value AND a trusted source link. */
export function sectionStat(section: HomepageSection): { value: string; sourceUrl: string } | null {
  if (!section.statValue || !section.statSourceUrl) return null;
  return { value: section.statValue, sourceUrl: section.statSourceUrl };
}

// ---------- readers ----------

/**
 * Published settings for the public site. Cookie-free public client
 * (same pattern as the catalog), so ISR/static pages stay cacheable.
 * Any failure returns defaults — the CMS can never break the site.
 */
export const getPublishedSiteSettings = cache(async (): Promise<SiteSettings> => {
  try {
    const supabase = createPublicClient();
    const { data, error } = await supabase
      .from("site_settings")
      .select("data")
      .eq("id", "published")
      .maybeSingle();
    if (error || !data) return structuredClone(DEFAULT_SITE_SETTINGS);
    // site_settings postdates the generated DB types; data is jsonb.
    return sanitizeSiteSettings((data as { data?: unknown }).data);
  } catch {
    return structuredClone(DEFAULT_SITE_SETTINGS);
  }
});

/**
 * Metadata for a public page: CMS SEO overrides (Arabic first, the site
 * default language) over the page's built-in fallback. Account/private
 * pages never call this — they keep createPrivateMetadata (always
 * noindex) regardless of CMS settings.
 */
export async function seoMetadataForPage(
  page: SeoPageKey,
  fallback: { title: string; description: string; path: string; keywords?: string[] }
): Promise<Metadata> {
  const settings = await getPublishedSiteSettings();
  const seo = settings.seo[page];
  return createSeoMetadata({
    title: seo.titleAr || seo.titleEn || fallback.title,
    description: seo.descriptionAr || seo.descriptionEn || fallback.description,
    path: fallback.path,
    keywords: fallback.keywords,
    index: seo.indexable,
    ogImage: seo.ogImage || undefined
  });
}
