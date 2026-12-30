import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { sanitizeLessonHtml } from "@/lib/sanitize";
import { createPublicClient } from "@/lib/supabase/public";
import { createSeoMetadata } from "@/lib/seo";
import type { CmsPage } from "@/lib/supabase/types";
import styles from "./cms-page.module.css";

// Batch 31: public-only page — cookie-free client + ISR (was force-dynamic).
export const revalidate = 300;
// ISR for dynamic params: generate on first hit, cache 300s (Batch 31).
export function generateStaticParams() { return []; }

type PageProps = { params: Promise<{ slug: string }> };

async function getPublishedPage(slug: string): Promise<CmsPage | null> {
  const supabase = createPublicClient();
  const { data } = await supabase
    .from("cms_pages")
    .select("id,slug,title_ar,title_en,body_ar,body_en,status,published_at,created_by,created_at,updated_at")
    .eq("slug", slug)
    .eq("status", "published")
    .maybeSingle();
  return (data ?? null) as CmsPage | null;
}

function plainText(html: string, max = 160) {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const path = `/cms/${slug}`;
  const page = await getPublishedPage(slug);
  if (!page) {
    return createSeoMetadata({
      title: "الصفحة غير موجودة",
      description: "لا توجد صفحة منشورة بهذا الرابط في Nurse Academy.",
      path,
      index: false,
      follow: false,
      canonical: false,
      includeSocial: false
    });
  }
  const description = plainText(page.body_ar) || plainText(page.body_en) || `صفحة ${page.title_ar} في Nurse Academy.`;
  return createSeoMetadata({
    title: page.title_ar,
    description,
    path,
    keywords: ["Nurse Academy", "التعليم التمريضي"]
  });
}

function formatDate(value: string | null) {
  if (!value) return "";
  return new Date(value).toLocaleDateString("ar-EG", { year: "numeric", month: "long", day: "numeric" });
}

export default async function PublicCmsPage({ params }: PageProps) {
  const { slug } = await params;
  const page = await getPublishedPage(slug);
  // Drafts, archived pages and unknown slugs all 404 — only published rows
  // are ever rendered, enforced both by the status filter and the public RLS
  // policy (cms_public_read: status = 'published').
  if (!page) notFound();
  const bodyAr = sanitizeLessonHtml(page.body_ar);
  const bodyEn = sanitizeLessonHtml(page.body_en);
  const hasRichAr = /<[a-z][\s\S]*>/i.test(bodyAr);
  const hasRichEn = /<[a-z][\s\S]*>/i.test(bodyEn);

  return (
    <main className="section">
      <div className="container">
        <article className={styles.page} dir="rtl" lang="ar">
          <header className={styles.header}>
            <h1>{page.title_ar}</h1>
            {page.published_at && <p className={styles.meta}>نُشرت في {formatDate(page.published_at)}</p>}
          </header>
          {bodyAr ? (
            hasRichAr ? (
              <div className="student-lesson-content" dangerouslySetInnerHTML={{ __html: bodyAr }} />
            ) : (
              <div className="student-lesson-content">
                {bodyAr.split(/\n{2,}/).map((paragraph, i) => (
                  <p key={i}>{paragraph}</p>
                ))}
              </div>
            )
          ) : (
            <p className="student-lesson-no-content">لم يُضف محتوى عربي لهذه الصفحة بعد.</p>
          )}
          {page.body_en.trim() && (
            <section className={styles.english} dir="ltr" lang="en">
              <h2>{page.title_en}</h2>
              {hasRichEn ? (
                <div className="student-lesson-content" dangerouslySetInnerHTML={{ __html: bodyEn }} />
              ) : (
                <div className="student-lesson-content">
                  {bodyEn.split(/\n{2,}/).map((paragraph, i) => (
                    <p key={i}>{paragraph}</p>
                  ))}
                </div>
              )}
            </section>
          )}
        </article>
      </div>
    </main>
  );
}
