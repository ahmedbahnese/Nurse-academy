"use client";

// Site footer — content from the Website CMS published settings
// (Batch 19); defaults reproduce the pre-CMS footer exactly. Contact and
// social links render only when the admin actually set them (no fake
// links).

import Link from "next/link";
import { BrandMark } from "@/components/brand-mark";
import { useLanguage } from "@/components/language-provider";
import {
  DEFAULT_SITE_SETTINGS,
  visibleSorted,
  type CmsLink,
  type SiteSettings
} from "@/lib/site-settings";

const SOCIAL_LABELS: Record<keyof SiteSettings["footer"]["socials"], { ar: string; en: string }> = {
  facebook: { ar: "فيسبوك", en: "Facebook" },
  youtube: { ar: "يوتيوب", en: "YouTube" },
  instagram: { ar: "إنستغرام", en: "Instagram" },
  x: { ar: "إكس", en: "X" },
  linkedin: { ar: "لينكدإن", en: "LinkedIn" },
  whatsapp: { ar: "واتساب", en: "WhatsApp" }
};

export function SiteFooter({
  identity = DEFAULT_SITE_SETTINGS.identity,
  footer = DEFAULT_SITE_SETTINGS.footer
}: {
  identity?: SiteSettings["identity"];
  footer?: SiteSettings["footer"];
}) {
  const { locale } = useLanguage();
  const ar = locale === "ar";
  const siteName = ar ? identity.siteNameAr : identity.siteNameEn;
  const tagline = ar ? identity.taglineAr : identity.taglineEn;
  const label = (link: CmsLink) => (ar ? link.labelAr || link.labelEn : link.labelEn || link.labelAr);
  const socials = (Object.keys(SOCIAL_LABELS) as Array<keyof typeof SOCIAL_LABELS>)
    .filter((key) => footer.socials[key]);

  return (
    <footer className="site-footer">
      <div className="container footer-inner">
        <div>
          <Link href="/" className="brand">
            {identity.logoUrl ? (
              // CMS logo URL (sanitized http/https or internal path).
              // eslint-disable-next-line @next/next/no-img-element
              <img className="brand-mark brand-mark-image" src={identity.logoUrl} alt={siteName} loading="lazy" decoding="async" />
            ) : (
              <BrandMark />
            )}
            <span className="brand-name"><strong>{siteName}</strong>{tagline ? <span>{tagline}</span> : null}</span>
          </Link>
          <p className="footer-copy">{ar ? footer.aboutAr : footer.aboutEn}</p>
          {footer.contactEmail || footer.contactPhone ? (
            <p className="footer-contact">
              {footer.contactEmail ? <a href={`mailto:${footer.contactEmail}`}>{footer.contactEmail}</a> : null}
              {footer.contactPhone ? (
                <a href={`tel:${footer.contactPhone.replace(/[^\d+]/g, "")}`} dir="ltr">{footer.contactPhone}</a>
              ) : null}
            </p>
          ) : null}
          {socials.length ? (
            <div className="footer-socials">
              {socials.map((key) => (
                <a key={key} href={footer.socials[key]} target="_blank" rel="noopener noreferrer">
                  {ar ? SOCIAL_LABELS[key].ar : SOCIAL_LABELS[key].en}
                </a>
              ))}
            </div>
          ) : null}
        </div>
        <div className="footer-links">
          {visibleSorted(footer.links).map((link) => (
            <Link key={`${link.url}-${link.order}`} href={link.url}>{label(link)}</Link>
          ))}
          {visibleSorted(footer.legalLinks).map((link) => (
            <Link key={`legal-${link.url}-${link.order}`} href={link.url}>{label(link)}</Link>
          ))}
        </div>
        <div className="footer-note">{ar ? footer.noteAr : footer.noteEn}</div>
      </div>
    </footer>
  );
}
