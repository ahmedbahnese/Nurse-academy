/**
 * Nurse Academy — platform module keys (single source of truth).
 *
 * Pure constants only: no Node / next/headers / Supabase imports, so this
 * file is safe to import from the Edge-runtime middleware as well as from
 * server components. The keys below are EXACTLY the ten keys seeded by
 * staged migration 20261130050000_platform_modules.sql — note the last one
 * is `nurse_ai` (underscore), not `nurse-ai`.
 *
 * The canonical reader lives in `@/lib/platform-modules.ts`; the
 * middleware keeps its own REST fetch (see middleware.ts) because it
 * cannot import the server Supabase client.
 */
export const MODULE_KEYS = [
  "courses",
  "exams",
  "assignments",
  "certificates",
  "opportunities",
  "cms",
  "media",
  "messages",
  "notifications",
  "nurse_ai"
] as const;

export type PlatformModuleKey = (typeof MODULE_KEYS)[number];

export const MODULE_LABELS: Record<PlatformModuleKey, { ar: string; en: string }> = {
  courses: { ar: "الدورات", en: "Courses" },
  exams: { ar: "الامتحانات", en: "Exams" },
  assignments: { ar: "الواجبات", en: "Assignments" },
  certificates: { ar: "الشهادات", en: "Certificates" },
  opportunities: { ar: "الفرص", en: "Opportunities" },
  cms: { ar: "صفحات CMS", en: "CMS pages" },
  media: { ar: "الوسائط", en: "Media" },
  messages: { ar: "الرسائل", en: "Messages" },
  notifications: { ar: "الإشعارات", en: "Notifications" },
  nurse_ai: { ar: "Nurse AI", en: "Nurse AI" }
};

export function isKnownModuleKey(value: string): value is PlatformModuleKey {
  return (MODULE_KEYS as readonly string[]).includes(value);
}
