import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Suspense } from "react";
import { JsonLd } from "@/components/json-ld";
import { LanguageProvider } from "@/components/language-provider";
import { SiteHeader } from "@/components/site-header";
import { ThemeProvider } from "@/components/theme-provider";
import { SiteFooter } from "@/components/site-footer";
import { RolePreviewBanner } from "@/components/role-preview-dashboard";
import { getDisabledModules } from "@/lib/platform-modules";
import type { SiteSettings } from "@/lib/site-settings";
import { getPublishedSiteSettingsCached } from "@/lib/site-settings-server";
import { AnnouncementBar } from "@/components/announcement-bar";
import { MobileNav } from "@/components/mobile-nav";
import { DEFAULT_DESCRIPTION, DEFAULT_KEYWORDS, OG_IMAGE_PATH, SITE_NAME, SITE_URL } from "@/lib/seo";
import "./globals.css";

const DEFAULT_TITLE = "تعليم التمريض والدورات الصحية | Nurse Academy";

export const viewport: Viewport = {
  themeColor: "#5B4BC4"
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  // Batch 17: installable app identity (logo icons + iOS home screen).
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" }
    ],
    apple: [{ url: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png" }]
  },
  appleWebApp: {
    capable: true,
    title: "Nurse Academy",
    statusBarStyle: "default"
  },
  title: {
    default: DEFAULT_TITLE,
    template: "%s | Nurse Academy"
  },
  description: DEFAULT_DESCRIPTION,
  keywords: DEFAULT_KEYWORDS,
  applicationName: SITE_NAME,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    url: "/",
    locale: "ar_SA",
    images: [
      {
        url: OG_IMAGE_PATH,
        width: 1200,
        height: 630,
        alt: "رسم تعليمي بهوية Nurse Academy لمشاركة صفحات تعليم التمريض"
      }
    ]
  },
  twitter: {
    card: "summary_large_image",
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    images: [OG_IMAGE_PATH]
  },
  robots: { index: true, follow: true }
};

const globalStructuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "EducationalOrganization",
      "@id": `${SITE_URL}/#organization`,
      name: SITE_NAME,
      url: SITE_URL,
      logo: `${SITE_URL}/nurse-academy-logo.svg`,
      description: DEFAULT_DESCRIPTION
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      url: SITE_URL,
      name: SITE_NAME,
      inLanguage: ["ar", "en"],
      publisher: { "@id": `${SITE_URL}/#organization` },
      potentialAction: {
        "@type": "SearchAction",
        target: `${SITE_URL}/catalog?q={search_term_string}`,
        "query-input": "required name=search_term_string"
      }
    }
  ]
};

// The disabled-modules read goes through cookies() (Supabase SSR client),
// so it MUST NOT run in the layout itself: that would make every route
// dynamic (the whole app was ƒ before this change, even /about). Instead it
// lives in this async component behind a Suspense boundary: the layout and
// the page shell prerender statically, and the header streams in per
// request. Fail-open is preserved — on any read failure the header renders
// with nothing hidden, and the fallback is the same header with [].
async function SiteHeaderWithModules({ settings }: { settings: SiteSettings }) {
  let disabledModules: string[] = [];
  try {
    disabledModules = await getDisabledModules();
  } catch {
    disabledModules = [];
  }
  return <SiteHeader disabledModules={disabledModules} identity={settings.identity} menu={settings.menu} />;
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Website CMS published settings (Batch 19). Read through the
  // cookie-free public client, so this does NOT opt pages into dynamic
  // rendering: static/ISR pages prerender with the settings of their
  // last revalidation, and any read failure falls back to defaults.
  const settings = await getPublishedSiteSettingsCached();
  const brandVars = {
    "--deep-purple": settings.identity.primaryColor,
    "--navy": settings.identity.primaryColor,
    "--primary-lavender": settings.identity.accentColor,
    "--blue": settings.identity.accentColor
  } as React.CSSProperties;
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <body>
        <JsonLd data={globalStructuredData} />
        <ThemeProvider>
          <LanguageProvider>
            <div className="site-frame" style={brandVars}>
              <AnnouncementBar announcement={settings.announcement} />
              <Suspense fallback={<SiteHeader identity={settings.identity} menu={settings.menu} />}>
                <SiteHeaderWithModules settings={settings} />
              </Suspense>
              {/* Client component (reads the display-only label cookie
                  after hydration) — no server dynamic read here, so
                  static pages keep their ISR. */}
              <RolePreviewBanner />
              <main>{children}</main>
              <SiteFooter identity={settings.identity} footer={settings.footer} />
              <MobileNav identity={settings.identity} menu={settings.menu} />
            </div>
          </LanguageProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
