import type { Metadata } from "next";
import { PageHero } from "@/components/page-hero";
import { CatalogExplorer } from "@/components/catalog-explorer";
import { createClient } from "@/lib/supabase/server";
import type { ManagedCourse } from "@/lib/supabase/types";

export const metadata: Metadata = {
  title: "الدورات التعليمية",
  description: "استكشف الدورات المنشورة وابحث حسب الموضوع أو المستوى."
};
export const dynamic = "force-dynamic";

export default async function CatalogPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.from("courses").select("id,title_ar,title_en,slug,description_ar,description_en,category_ar,category_en,level_ar,level_en,status,created_at,updated_at").eq("status", "published").order("created_at", { ascending: false });
  return (
    <>
      <PageHero title={{ ar: "اكتشف الدورات", en: "Explore courses" }} description={{ ar: "دورات منشورة من نيرس أكاديمي، إلى جانب أمثلة واجهة موسومة بأنها تجريبية.", en: "Published Nurse Academy courses alongside clearly labeled sample entries." }} />
      <CatalogExplorer initialQuery={q} managedCourses={(data ?? []) as ManagedCourse[]} />
    </>
  );
}
