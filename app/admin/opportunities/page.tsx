import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { OpportunityForm, type Opportunity } from "@/components/opportunity-form";
import { createSeoMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = createSeoMetadata({
  title: "إدارة الفرص والمنح",
  description: "لوحة خاصة لإنشاء الفرص ونشرها وإلغاء نشرها في Nurse Academy؛ الوصول مخصص للمسؤولين الموثقين.",
  path: "/admin/opportunities",
  index: false,
  follow: false
});

export default async function AdminOpportunitiesPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const currentUser = await requireRole("admin");
  const ar = currentUser.preferredLanguage === "ar";
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("opportunities")
    .select("id,title_ar,title_en,description_ar,description_en,opportunity_type,country,specialty,deadline_at,source_url,source_name,verified_at,status,created_at,updated_at")
    .order("updated_at", { ascending: false })
    .limit(200);
  const opportunities = (data ?? []) as Opportunity[];
  const params = await searchParams;
  const status = params.status ?? "";
  const notice =
    status === "opportunity-saved"
      ? ar ? "تم الحفظ." : "Saved."
      : status === "opportunity-deleted"
        ? ar ? "حُذفت الفرصة." : "Opportunity deleted."
        : status === "publish-incomplete"
          ? ar ? "لا يمكن نشر الفرصة قبل إدخال رابط مصدر رسمي يبدأ بـ https:// وتاريخ تحقق." : "An opportunity cannot be published before an official https:// source URL and a verification date are entered."
          : status
            ? status.startsWith("invalid")
              ? ar ? "البيانات غير مكتملة أو غير صالحة." : "Some required data is missing or invalid."
              : ar ? "تعذر تنفيذ العملية. تحقق من البيانات أو أعد المحاولة." : "The operation failed. Check the data and try again."
            : "";
  const publishedCount = opportunities.filter((item) => item.status === "published").length;
  const draftCount = opportunities.filter((item) => item.status === "draft").length;

  return (
    <section className="section admin-page">
      <div className="container" dir={ar ? "rtl" : "ltr"}>
        <div className="admin-heading admin-hero">
          <div>
            <p className="section-kicker">{ar ? "إدارة المنصة" : "PLATFORM ADMINISTRATION"}</p>
            <h1 className="page-title">{ar ? "إدارة الفرص والمنح" : "Manage opportunities"}</h1>
            <p className="page-description">
              {ar
                ? "كل الفرص بكل حالاتها، وليست المنشورة فقط. تُنشر الفرصة فقط بعد إدخال مصدر رسمي وتاريخ تحقق، وتظهر المنشورة منها في الصفحة العامة."
                : "All opportunities in every status, not only published ones. An opportunity is published only after an official source and a verification date are entered, and only published ones appear on the public page."}
            </p>
          </div>
        </div>
        <p className={notice ? "form-message" : ""} role="status">
          {notice || null}
          <Link href="/admin" className="text-link">{ar ? "العودة إلى لوحة الإدارة" : "Back to admin dashboard"}</Link>
          {" · "}
          <Link href="/opportunities" className="text-link">{ar ? "عرض الصفحة العامة للفرص" : "View public opportunities page"}</Link>
        </p>
        {error ? (
          <div className="platform-state platform-state-error">
            <h2>{ar ? "تعذر تحميل الفرص" : "Opportunities could not be loaded"}</h2>
            <p>
              {ar
                ? "تعذر تحميل بيانات الفرص من قاعدة البيانات. لم تُستبدل البيانات غير المتاحة بحالة فارغة أو سجلات تجريبية؛ حاول مرة أخرى لاحقًا."
                : "Opportunity data could not be loaded from the database. Unavailable data is not presented as empty or replaced with sample records; try again later."}
            </p>
          </div>
        ) : (
          <>
            <OpportunityForm preferredLanguage={ar ? "ar" : "en"} />
            <section className="admin-section" aria-labelledby="opportunities-title">
              <div className="admin-section-heading">
                <div>
                  <p className="section-kicker">{ar ? "الكل" : "ALL"}</p>
                  <h2 id="opportunities-title">
                    {ar ? "الفرص" : "Opportunities"} <span className="count-pill">{opportunities.length}</span>{" "}
                    <span className="count-pill">{ar ? `منشورة: ${publishedCount}` : `Published: ${publishedCount}`}</span>{" "}
                    <span className="count-pill">{ar ? `مسودات: ${draftCount}` : `Drafts: ${draftCount}`}</span>
                  </h2>
                </div>
              </div>
              {opportunities.length === 0 ? (
                <div className="empty-state">
                  <h2>{ar ? "لا توجد فرص في قاعدة البيانات بعد" : "No opportunities in the database yet"}</h2>
                  <p>
                    {ar
                      ? "استخدم نموذج الإضافة أعلاه لإدخال أول فرصة. تبقى الفرصة مسودة حتى تُنشر بعد إدخال مصدر رسمي وتاريخ تحقق."
                      : "Use the form above to add the first opportunity. It stays a draft until it is published with an official source and a verification date."}
                  </p>
                </div>
              ) : (
                <div className="admin-course-list">
                  {opportunities.map((opportunity) => (
                    <OpportunityForm key={opportunity.id} opportunity={opportunity} preferredLanguage={ar ? "ar" : "en"} />
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </section>
  );
}
