import type { Metadata } from "next";
import CmsPageForm from "@/components/cms-page-form";
import { requireRole } from "@/lib/auth";
import { createSeoMetadata } from "@/lib/seo";
import { createCmsPageAction } from "@/app/admin/cms/actions";
import styles from "../cms.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = createSeoMetadata({
  title: "صفحة محتوى جديدة",
  description: "إنشاء صفحة محتوى عامة جديدة في Nurse Academy؛ للمسؤولين فقط.",
  path: "/admin/cms/new",
  index: false,
  follow: false
});

const noticeCopy: Record<string, string> = {
  "invalid-page": "البيانات غير مكتملة أو غير صالحة — تأكد من العنوانين والرابط المختصر.",
  "slug-taken": "الرابط المختصر مستخدم من قبل — اختر رابطًا آخر.",
  "page-error": "تعذر إنشاء الصفحة. تحقق من البيانات أو أعد المحاولة."
};

export default async function NewCmsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await requireRole("admin");
  const params = await searchParams;
  const notice = params.status ? noticeCopy[params.status] ?? "" : "";
  return (
    <main className="section">
      <div className="container">
        <div className={styles.header}>
          <div>
            <span className="eyebrow">
              <span className="eyebrow-dot" />
              إدارة المحتوى
            </span>
            <h1>صفحة محتوى جديدة</h1>
            <p>املأ العنوانين والرابط المختصر والمحتوى. تبقى الصفحة مسودة حتى تختار «منشورة» — عندها تظهر للزوار على ‎/cms/&lt;slug&gt;‎.</p>
          </div>
        </div>
        {notice && (
          <p className="form-message" role="status">
            {notice}
          </p>
        )}
        <CmsPageForm mode="create" action={createCmsPageAction} />
      </div>
    </main>
  );
}
