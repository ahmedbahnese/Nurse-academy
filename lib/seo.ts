import type { Metadata } from "next";

export const SITE_NAME = "Nurse Academy";
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://nurseacdemy.vercel.app").replace(/\/+$/, "");
// Batch 33: optimized PNG served by app/og-image/route.ts from an embedded
// base64 module (binary public/og-image.png cannot travel via push-files).
export const OG_IMAGE_PATH = "/og-image";

export const DEFAULT_DESCRIPTION =
  "اكتشف دورات تعليمية في التمريض من نيرس أكاديمي. تصفح كتالوج الدورات المنشورة ومحتوى المعاينة مع توضيح العينات التجريبية.";

export const DEFAULT_KEYWORDS = [
  "تعليم التمريض",
  "دورات تمريض",
  "التعليم الصحي",
  "Nurse Academy",
  "تعلم صحي"
];

const BRAND_SUFFIX = " | Nurse Academy";
const MAX_TITLE_LENGTH = 43;
const MAX_DESCRIPTION_LENGTH = 160;

function fitTitle(value: string) {
  const title = value.trim().replace(/\s+/g, " ");
  if (title.length <= MAX_TITLE_LENGTH) return title;
  return `${title.slice(0, MAX_TITLE_LENGTH - 1).trimEnd()}…`;
}

function fitDescription(value: string) {
  let description = value.trim().replace(/\s+/g, " ");
  if (description.length < 50) {
    description = `${description} اكتشف المزيد عبر Nurse Academy.`.trim();
  }
  if (description.length <= MAX_DESCRIPTION_LENGTH) return description;
  return `${description.slice(0, MAX_DESCRIPTION_LENGTH - 1).trimEnd()}…`;
}

function brandedTitle(title: string) {
  return title.endsWith(BRAND_SUFFIX) ? title : `${title}${BRAND_SUFFIX}`;
}

export type SeoMetadataOptions = {
  title: string;
  description: string;
  path: string;
  keywords?: string[];
  index?: boolean;
  follow?: boolean;
  canonical?: boolean;
  includeSocial?: boolean;
  openGraphType?: "website" | "article";
  /** CMS share-image override (Batch 19); defaults to OG_IMAGE_PATH. */
  ogImage?: string;
};

export type PrivateMetadataOptions = {
  title: string;
  description: string;
  path: string;
};

/**
 * Metadata for private/account pages: never indexed, never followed.
 * Same title/description/canonical behaviour as createSeoMetadata, but
 * with social tags omitted — private pages should not produce share cards.
 */
export function createPrivateMetadata({ title, description, path }: PrivateMetadataOptions): Metadata {
  return createSeoMetadata({
    title,
    description,
    path,
    index: false,
    follow: false,
    includeSocial: false
  });
}

export function createSeoMetadata({
  title: rawTitle,
  description: rawDescription,
  path,
  keywords = [],
  index = true,
  follow = true,
  canonical = true,
  includeSocial = true,
  openGraphType = "website",
  ogImage = OG_IMAGE_PATH
}: SeoMetadataOptions): Metadata {
  const title = fitTitle(rawTitle);
  const description = fitDescription(rawDescription);
  const canonicalPath = path.startsWith("/") ? path : `/${path}`;
  const normalizedKeywords = [...new Set([...DEFAULT_KEYWORDS, ...keywords].map((item) => item.trim()).filter(Boolean))].slice(0, 8);
  const socialTitle = brandedTitle(title);

  return {
    title,
    description,
    keywords: normalizedKeywords,
    ...(canonical ? { alternates: { canonical: canonicalPath } } : {}),
    ...(includeSocial
      ? {
          openGraph: {
            type: openGraphType,
            siteName: SITE_NAME,
            title: socialTitle,
            description,
            url: canonicalPath,
            locale: "ar_SA",
            images: [
              {
                url: ogImage,
                width: 1200,
                height: 630,
                alt: "رسم تعليمي بهوية Nurse Academy لمشاركة صفحات تعليم التمريض"
              }
            ]
          },
          twitter: {
            card: "summary_large_image" as const,
            title: socialTitle,
            description,
            images: [ogImage]
          }
        }
      : {}),
    robots: { index, follow }
  };
}
