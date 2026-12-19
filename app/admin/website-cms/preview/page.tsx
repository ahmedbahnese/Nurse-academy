import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createPrivateMetadata } from "@/lib/seo";
import { visibleSorted } from "@/lib/site-settings";
import { getSiteSettingsRows } from "@/lib/site-settings-server";
import { AnnouncementBar } from "@/components/announcement-bar";
import { CmsSections } from "@/components/cms-sections";

export const metadata: Metadata = createPrivateMetadata({
  title: "معاينة المسودة",
  description: "معاينة مسودة إدارة محتوى الموقع — للمدير فقط.",
  path: "/admin/website-cms/preview"
});

export const dynamic = "force-dynamic";

// Draft preview (Batch 19): admin-only, force-dynamic, noindex. Renders
// the SAVED draft (identity/menu/announcement/hero/sections/footer) so
// the editor iframe can show phone (390px) and desktop widths. Visitors
// can never reach this: requireRole + draft row is admin-only in RLS.
export default async function WebsiteCmsPreviewPage() {
  await requireRole("admin");
  const { draft } = await getSiteSettingsRows();
  const { identity, hero, footer } = draft;
  const brandVars = {
    "--deep-purple": identity.primaryColor,
    "--navy": identity.primaryColor,
    "--primary-lavender": identity.accentColor,
    "--blue": identity.accentColor
  } as React.CSSProperties;

  return (
    <div className="wcms-preview" style={brandVars}>
      <p className="wcms-preview-badge">معاينة المسودة — لا يراها الزوار</p>
      <AnnouncementBar announcement={draft.announcement} />
      <header className="site-header">
        <div className="container header-inner">
          <span className="brand">
            {identity.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img className="brand-mark brand-mark-image" src={identity.logoUrl} alt={identity.siteNameAr} />
            ) : null}
            <span className="brand-name">
              <strong>{identity.siteNameAr}</strong>
              {identity.taglineAr ? <span>{identity.taglineAr}</span> : null}
            </span>
          </span>
          <nav className="primary-nav" aria-label="معاينة القائمة">
            {visibleSorted(draft.menu).map((link) => (
              <Link key={`${link.url}-${link.order}`} href={link.url}>{link.labelAr || link.labelEn}</Link>
            ))}
          </nav>
        </div>
      </header>

      <section className="hero hero-unified">
        <div className="container hero-layout">
          <div>
            <span className="eyebrow"><span className="eyebrow-dot" />{hero.eyebrowAr}</span>
            <h1>{hero.titleAr}</h1>
            <p className="hero-copy">{hero.bodyAr}</p>
            <div className="hero-actions">
              <Link href={hero.primaryUrl} className="button button-primary">{hero.primaryLabelAr}</Link>
              <Link href={hero.secondaryUrl} className="button button-secondary">{hero.secondaryLabelAr}</Link>
            </div>
          </div>
          {hero.imageUrl ? (
            <div className="hero-visual">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="hero-cms-image" src={hero.imageUrl} alt={hero.titleAr} />
            </div>
          ) : null}
        </div>
      </section>

      <CmsSections sections={draft.sections} />

      <footer className="site-footer">
        <div className="container footer-inner">
          <div>
            <span className="brand">
              <span className="brand-name">
                <strong>{identity.siteNameAr}</strong>
                {identity.taglineAr ? <span>{identity.taglineAr}</span> : null}
              </span>
            </span>
            <p className="footer-copy">{footer.aboutAr}</p>
          </div>
          <div className="footer-links">
            {visibleSorted(footer.links).map((link) => (
              <Link key={`${link.url}-${link.order}`} href={link.url}>{link.labelAr || link.labelEn}</Link>
            ))}
            {visibleSorted(footer.legalLinks).map((link) => (
              <Link key={`legal-${link.url}-${link.order}`} href={link.url}>{link.labelAr || link.labelEn}</Link>
            ))}
          </div>
          <div className="footer-note">{footer.noteAr}</div>
        </div>
      </footer>
    </div>
  );
}
