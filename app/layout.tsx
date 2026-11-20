import type { Metadata } from "next";
import type { ReactNode } from "react";
import { LanguageProvider } from "@/components/language-provider";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "نيرس أكاديمي | Nurse Academy",
    template: "%s | Nurse Academy"
  },
  description:
    "اكتشف دورات تمريض تجريبية من مدرسين وأكاديميات متعددة في Nurse Academy.",
  keywords: ["تعليم التمريض", "دورات تمريض", "Nurse Academy", "تعلم صحي", "أكاديميات تمريض"],
  applicationName: "Nurse Academy",
  openGraph: {
    type: "website",
    siteName: "Nurse Academy",
    title: "نيرس أكاديمي | Nurse Academy",
    description: "سوق تعليمي تجريبي متعدد المدرسين والأكاديميات."
  },
  twitter: {
    card: "summary",
    title: "نيرس أكاديمي | Nurse Academy",
    description: "سوق تعليمي تجريبي متعدد المدرسين والأكاديميات."
  }
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <body>
        <LanguageProvider>
          <div className="site-frame">
            <SiteHeader />
            <main>{children}</main>
            <SiteFooter />
          </div>
        </LanguageProvider>
      </body>
    </html>
  );
}
