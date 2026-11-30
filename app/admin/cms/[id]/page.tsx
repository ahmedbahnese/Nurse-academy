import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import CmsPageForm from "@/components/cms-page-form";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createSeoMetadata } from "@/lib/seo";
import type { CmsPage } from "@/lib/supabase/types";
import { publishCmsPageAction, unpublishCmsPageAction, updateCmsPageAction } from "@/app/admin/cms/actions";
import styles from "../cms.module.css";

export const dynamic = "force-dynamic";

type PageProps = { params: Promise<{ id: string }>; searchParams: Promise<{ status?: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  return createSeoMetadata({
    title: "تحرير صفحة محتوى",
    description: "تحرير صفحة محتوى عامة ونشرها أو إلغاء نشرها في Nurse Academy؛ للمسؤولين فقط.",
    path: `/admin/cms/${id}`,
    index: false,
    follow: false
  });
}

const noticeCopy: Record<string, string> = {
  "page-saved": "تم حفظ الصفحة.",
  "page-published": "تم نشر الصفحة — أصبحت عامة على /cms/<slug>.",
  "page-unpublished": "تم إلغاء نشر الصفحة — لم تعد تظهر للزوار.",
  "invalid-page": "البيانات غير مكتملة أو غير صالحة — تأكد من العنوانين والرابط المختصر.",
  "slug-taken": "الرابط المختصر مستخدم من قبل — اختر رابطًا آخر.",
  "page-error": "تعذر تنفيذ العملية. تحقق من البيانات أو أعد المحاولة."
};

export default async function EditCmsPage({ params, searchParams }: PageProps) {
  await requireRole("admin");
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase
    .from("cms_pages")
    .select("id,slug,title_ar,title_en,body_ar,body_en,status,published_at,created_by,created_at,updated_at")
    .eq("id", id)
    .maybeSingle();
  if (!data) notFound();
  const page = data as CmsPage;
  const query = await searchParams;
  const notice = query.status ? noticeCopy[query.status] ?? "" : "";

  return (
    <main className="section">
      <div className="container">
        <div className={styles.header}>
          <div>
            <span className="eyebrow">
              <span className="eyebrow-dot" />
              إدارة المحتوى
            </span>
            <h1>تحرير: {page.title_ar}</h1>
            <p>
              الرابط العام: <code dir="ltr">/cms/{page.slug}</code>
              {page.status === "published" ? " — الصفحة منشورة حاليًا." : page.status === "archived" ? " — الصفحة مؤرشفة." : " — الصفحة مسودة غير ظاهرة للزوار."}
            </p>
          </div>
          <div className={styles.headerActions}>
            {page.status === "published" ? (
              <>
                <form action={unpublishCmsPageAction}>
                  <input type="hidden" name="page_id" value={page.id} />
                  <button className="button button-secondary" type="submit">
                    إلغاء النشر
                  </button>
                </form>
                <Link className="button button-secondary" href={`/cms/${page.slug}`} target="_blank" rel="noreferrer">
                  عرض الصفحة العامة
                </Link>
              </>
            ) : (
              <form action={publishCmsPageAction}>
                <input type="hidden" name="page_id" value={page.id} />
                <button className="button button-primary" type="submit">
                  نشر الصفحة
                </button>
              </form>
            )}
          </div>
        </div>
        {notice && (
          <p className="form-message" role="status">
            {notice}
          </p>
        )}
        <CmsPageForm mode="edit" page={page} action={updateCmsPageAction} />
      </div>
    </main>
  );
}
