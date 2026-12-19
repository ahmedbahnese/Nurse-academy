import type { Metadata } from "next";
import { PageHero } from "@/components/page-hero";
import { ContactForm } from "@/components/contact-form";
import { seoMetadataForPage } from "@/lib/site-settings";

// ISR 60s so Website CMS edits (header/footer/SEO) appear without a rebuild.
export const revalidate = 60;

export function generateMetadata(): Promise<Metadata> {
  return seoMetadataForPage("contact", {
  title: "تواصل معنا",
  description: "راسل إدارة Nurse Academy: سؤال، اقتراح، بلاغ عن مشكلة تقنية، أو طلب تفعيل دور مدرّس.",
  path: "/contact",
  keywords: ["تواصل نيرس أكاديمي", "راسل إدارة المنصة", "دعم نيرس أكاديمي"]
});
}

export default function ContactPage() {
  return (
    <>
      <PageHero
        title={{ ar: "تواصل معنا", en: "Contact us" }}
        description={{ ar: "سؤال أو اقتراح أو مشكلة تقنية؟ اكتب لنا وستُحفظ رسالتك لدى إدارة المنصة.", en: "A question, suggestion, or technical issue? Write to us and your message will be stored for the platform administrators." }}
      />
      <section className="section section-tight">
        <div className="container">
          <div className="form-card">
            <ContactForm />
          </div>
        </div>
      </section>
    </>
  );
}
