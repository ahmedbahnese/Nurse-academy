import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { createPrivateMetadata } from "@/lib/seo";
import { getSiteSettingsRows } from "@/lib/site-settings-server";
import { WebsiteCmsEditor } from "@/components/website-cms-editor";

export const metadata: Metadata = createPrivateMetadata({
  title: "إدارة محتوى الموقع",
  description: "إدارة هوية الموقع والصفحة الرئيسية والقائمة والفوتر وSEO والإعلانات والإشعارات.",
  path: "/admin/website-cms"
});

export const dynamic = "force-dynamic";

// Website CMS hub (Batch 19) — organized like Sahty's CMS, in Nurse
// Academy lavender. Edits go to the draft row; visitors only ever see
// the published row. The pages editor (/admin/cms) is untouched and
// linked from the «الصفحات» tab.
export default async function WebsiteCmsPage() {
  await requireRole("admin");
  const rows = await getSiteSettingsRows();
  return (
    <section className="section section-tight">
      <div className="container">
        <span className="section-kicker">Website CMS</span>
        <h1 className="section-title">إدارة محتوى الموقع</h1>
        <p className="section-copy">
          عدّل الهوية والصفحة الرئيسية والقائمة والفوتر وSEO والإعلانات من هنا دون تعديل الكود.
          التعديلات تُحفظ كمسودة لا يراها الزوار، ولا تظهر على الموقع إلا بعد «نشر فوري».
        </p>
        <WebsiteCmsEditor
          initialDraft={rows.draft}
          published={rows.published}
          draftUpdatedAt={rows.draftUpdatedAt}
          publishedUpdatedAt={rows.publishedUpdatedAt}
          initiallyDirty={rows.dirty}
        />
      </div>
    </section>
  );
}
