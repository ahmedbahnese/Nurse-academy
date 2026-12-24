import type { Metadata } from "next";
import { breadcrumbSchema, JsonLd } from "@/components/json-ld";
import { PageHero } from "@/components/page-hero";
import { CatalogExplorer } from "@/components/catalog-explorer";
import { createPublicClient } from "@/lib/supabase/public";
import { SITE_URL } from "@/lib/seo";
import { seoMetadataForPage } from "@/lib/site-settings";
import type { ManagedCourse } from "@/lib/supabase/types";
import { enrichCourses } from "@/lib/public-courses";

export function generateMetadata(): Promise<Metadata> {
  return seoMetadataForPage("catalog", {
  title: "كتالوج دورات التمريض",
  description: "استكشف دورات تعليم التمريض المنشورة في Nurse Academy وابحث حسب الموضوع والمستوى.",
  path: "/catalog",
  keywords: ["كتالوج دورات تمريض", "دورات تعليم صحي", "دورات منشورة"]
});
}
// The catalog is the same for every visitor (no user data, published-only
// query), so it is cached for 60s instead of re-rendered on every visit:
// the measured TTFB was ~2.8s dynamic. A course published just now appears
// here within a minute; drafts can never leak, the query still filters
// status='published' at render time.
export const revalidate = 60;

export default async function CatalogPage() {
  const supabase = createPublicClient();
  const { data, error } = await supabase
    .from("courses")
    .select("id,title_ar,title_en,slug,description_ar,description_en,category_ar,category_en,level_ar,level_en,status,created_at,updated_at")
    .eq("status", "published")
    .order("created_at", { ascending: false })
    .limit(100);

  return (
    <>
      <JsonLd data={breadcrumbSchema([
        { name: "الرئيسية", url: SITE_URL },
        { name: "كتالوج الدورات", url: `${SITE_URL}/catalog` }
      ])} />
      <PageHero
        title={{ ar: "اكتشف الدورات", en: "Explore courses" }}
        description={{ ar: "تصفح الدورات المنشورة فعليًا في Nurse Academy. لا تظهر سجلات توضيحية أو تجريبية.", en: "Browse courses actually published in Nurse Academy. No illustrative or sample records are shown." }}
      />
      <CatalogExplorer managedCourses={await enrichCourses(supabase, (data ?? []) as ManagedCourse[])} coursesLoadError={Boolean(error)} />
    </>
  );
}
