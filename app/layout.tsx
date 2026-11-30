import type { Metadata } from "next";
import type { ReactNode } from "react";
import { JsonLd } from "@/components/json-ld";
import { LanguageProvider } from "@/components/language-provider";
import { SiteHeader } from "@/components/site-header";
import { ThemeProvider } from "@/components/theme-provider";
import { SiteFooter } from "@/components/site-footer";
import { getDisabledModules } from "@/lib/platform-modules";
import { DEFAULT_DESCRIPTION, DEFAULT_KEYWORDS, OG_IMAGE_PATH, SITE_NAME, SITE_URL } from "@/lib/seo";
import "./globals.css";

const DEFAULT_TITLE = "تعليم التمريض والدورات الصحية | Nurse Academy";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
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

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Fail-open: getDisabledModules() never throws (any read failure means
  // "nothing disabled"), but the try/catch keeps the whole layout from
  // ever crashing on a module-config read. Note: reading via cookies()
  // makes this layout dynamic, so routes that were statically rendered
  // now render on request — see the batch 3 report.
  let disabledModules: string[] = [];
  try {
    disabledModules = await getDisabledModules();
  } catch {
    disabledModules = [];
  }

  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <body>
        <JsonLd data={globalStructuredData} />
        <ThemeProvider>
          <LanguageProvider>
            <div className="site-frame">
              <SiteHeader disabledModules={disabledModules} />
              <main>{children}</main>
              <SiteFooter />
            </div>
          </LanguageProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
