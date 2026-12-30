import type { Metadata } from "next";
import { createPublicClient } from "@/lib/supabase/public";
import { PageHero } from "@/components/page-hero";
import { createSeoMetadata } from "@/lib/seo";

// Batch 31: public-only page — cookie-free client + ISR (was force-dynamic).
export const revalidate = 300;
export const metadata: Metadata = createSeoMetadata({
  title: "الفرص والمنح التمريضية",
  description: "فرص تعليمية ومهنية موثقة بمصدر رسمي وتاريخ تحقق داخل Nurse Academy.",
  path: "/opportunities",
  keywords: ["منح تمريض", "تدريب تمريض", "فرص مهنية"]
});

type Opportunity = {
  id: string;
  title_ar: string;
  title_en: string;
  description_ar: string;
  description_en: string;
  opportunity_type: string;
  country: string;
  specialty: string;
  deadline_at: string | null;
  source_url: string;
  source_name: string;
  verified_at: string | null;
};

export default async function OpportunitiesPage() {
  const supabase = createPublicClient();
  const { data, error } = await supabase
    .from("opportunities")
    .select("id,title_ar,title_en,description_ar,description_en,opportunity_type,country,specialty,deadline_at,source_url,source_name,verified_at")
    .eq("status", "published")
    .order("deadline_at", { ascending: true, nullsFirst: false })
    .limit(100);
  const opportunities = (data ?? []) as Opportunity[];

  return (
    <>
      <PageHero title={{ ar: "الفرص والمنح", en: "Opportunities" }} description={{ ar: "فرص منشورة فقط بعد إدخال مصدر رسمي وتاريخ تحقق. لا نعرض فرصًا تجريبية أو غير موثقة.", en: "Only opportunities with an official source and verification date are published. No sample opportunities are shown." }} />
      <section className="section"><div className="container">
        {error ? <div className="platform-state platform-state-error"><h2>تعذر تحميل الفرص</h2><p>حاول تحديث الصفحة لاحقًا. لم يتم استبدال النتائج ببيانات تجريبية.</p></div> : opportunities.length === 0 ? <div className="platform-state"><span className="platform-state-icon">◎</span><h2>لا توجد فرص منشورة حاليًا</h2><p>ستظهر هنا المنح وبرامج التدريب والوظائف بعد مراجعتها وإدخال رابط مصدر رسمي وتاريخ تحقق.</p></div> : <div className="platform-card-grid">{opportunities.map((opportunity) => <article className="platform-card" key={opportunity.id}><div className="platform-card-top"><span className="platform-pill">{opportunity.opportunity_type}</span>{opportunity.country && <span className="platform-muted">{opportunity.country}</span>}</div><h2>{opportunity.title_ar || opportunity.title_en}</h2><p>{opportunity.description_ar || opportunity.description_en}</p>{opportunity.specialty && <p className="platform-muted">التخصص: {opportunity.specialty}</p>}<div className="platform-card-footer"><span>{opportunity.verified_at ? `تم التحقق: ${new Intl.DateTimeFormat("ar").format(new Date(opportunity.verified_at))}` : "مصدر موثق"}</span><a href={opportunity.source_url} target="_blank" rel="noreferrer">المصدر الرسمي ↗</a></div></article>)}</div>}
      </div></section>
    </>
  );
}
