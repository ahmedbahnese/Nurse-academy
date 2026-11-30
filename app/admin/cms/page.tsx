import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createSeoMetadata } from "@/lib/seo";
import type { CmsPage, CmsPageStatus } from "@/lib/supabase/types";
import styles from "./cms.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = createSeoMetadata({
  title: "إدارة صفحات المحتوى (CMS)",
  description: "إنشاء صفحات المحتوى العامة وتحريرها ونشرها في Nurse Academy؛ للمسؤولين فقط.",
  path: "/admin/cms",
  index: false,
  follow: false
});

const statusLabel: Record<CmsPageStatus, string> = {
  draft: "مسودة",
  published: "منشورة",
  archived: "مؤرشفة"
};

const noticeCopy: Record<string, string> = {
  "page-saved": "تم حفظ الصفحة.",
  "page-not-found": "الصفحة غير موجودة.",
  "invalid-page": "البيانات غير مكتملة أو غير صالحة — تأكد من العنوانين والرابط المختصر.",
  "slug-taken": "الرابط المختصر مستخدم من قبل — اختر رابطًا آخر.",
  "page-error": "تعذر تنفيذ العملية. تحقق من البيانات أو أعد المحاولة."
};

function formatDate(value: string) {
  return new Date(value).toLocaleDateString("ar-EG", { year: "numeric", month: "short", day: "numeric" });
}

export default async function CmsAdminPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const currentUser = await requireRole("admin");
  const ar = currentUser.preferredLanguage !== "en";
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("cms_pages")
    .select("id,slug,title_ar,title_en,body_ar,body_en,status,published_at,created_by,created_at,updated_at")
    .order("updated_at", { ascending: false })
    .limit(200);
  const pages = (data ?? []) as CmsPage[];
  const params = await searchParams;
  const notice = params.status ? noticeCopy[params.status] ?? "" : "";

  return (
    <main className="section">
      <div className="container">
        <div className={styles.header}>
          <div>
            <span className="eyebrow">
              <span className="eyebrow-dot" />
              {ar ? "إدارة المحتوى" : "CONTENT MANAGEMENT"}
            </span>
            <h1>صفحات المحتوى (CMS)</h1>
            <p>صفحات عامة مثل «من نحن» و«الشروط» تُعرض على ‎/cms/&lt;slug&gt;‎ بعد النشر فقط. لا توجد صفحات تجريبية هنا — القائمة من قاعدة البيانات مباشرة.</p>
          </div>
          <div className={styles.headerActions}>
            <Link href="/admin/cms/new" className="button button-primary">
              صفحة جديدة
            </Link>
            <Link href="/admin" className="button button-secondary">
              العودة للإدارة
            </Link>
          </div>
        </div>
        {notice && (
          <p className="form-message" role="status">
            {notice}
          </p>
        )}
        {error && (
          <p className="form-message" role="alert">
            تعذر تحميل الصفحات من قاعدة البيانات. أعد المحاولة لاحقًا.
          </p>
        )}
        {!error && pages.length === 0 && (
          <div className={styles.empty}>
            <h2>لا توجد صفحات محتوى بعد</h2>
            <p>أنشئ أول صفحة — مثل «من نحن» أو «سياسة الخصوصية» — وستظهر هنا فور إنشائها، وعلى موقعك العام بعد نشرها.</p>
            <Link href="/admin/cms/new" className="button button-primary">
              إنشاء أول صفحة
            </Link>
          </div>
        )}
        {pages.length > 0 && (
          <ul className={styles.list}>
            {pages.map((page) => (
              <li key={page.id} className={styles.row}>
                <div className={styles.rowMain}>
                  <div className={styles.rowHeading}>
                    <h2>{page.title_ar}</h2>
                    <span className={`status-pill status-${page.status}`}>{statusLabel[page.status]}</span>
                  </div>
                  <p className={styles.rowEn} dir="ltr">
                    {page.title_en}
                  </p>
                  <p className={styles.rowMeta}>
                    <code dir="ltr">/cms/{page.slug}</code>
                    {" · "}
                    آخر تحديث: {formatDate(page.updated_at)}
                    {page.published_at ? ` · نُشرت: ${formatDate(page.published_at)}` : ""}
                  </p>
                </div>
                <div className={styles.rowActions}>
                  <Link className="button button-secondary button-small" href={`/admin/cms/${page.id}`}>
                    تحرير
                  </Link>
                  {page.status === "published" && (
                    <Link className="text-link" href={`/cms/${page.slug}`} target="_blank" rel="noreferrer">
                      عرض الصفحة العامة
                    </Link>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
