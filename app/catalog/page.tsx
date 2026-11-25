import type { Metadata } from "next";
import { breadcrumbSchema, JsonLd } from "@/components/json-ld";
import { PageHero } from "@/components/page-hero";
import { CatalogExplorer } from "@/components/catalog-explorer";
import { createClient } from "@/lib/supabase/server";
import { createSeoMetadata, SITE_URL } from "@/lib/seo";
import type { ManagedCourse } from "@/lib/supabase/types";

export const metadata: Metadata = createSeoMetadata({
  title: "كتالوج دورات التمريض",
  description: "استكشف دورات تعليم التمريض المنشورة في Nurse Academy وابحث حسب الموضوع والمستوى.",
  path: "/catalog",
  keywords: ["كتالوج دورات تمريض", "دورات تعليم صحي", "دورات منشورة"]
});
export const dynamic = "force-dynamic";

export default async function CatalogPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  const supabase = await createClient();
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
      <CatalogExplorer initialQuery={q} managedCourses={(data ?? []) as ManagedCourse[]} coursesLoadError={Boolean(error)} />
    </>
  );
}
