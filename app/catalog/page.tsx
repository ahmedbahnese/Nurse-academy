import type { Metadata } from "next";
import { PageHero } from "@/components/page-hero";
import { CatalogExplorer } from "@/components/catalog-explorer";

export const metadata: Metadata = {
  title: "الدورات التعليمية",
  description: "استكشف دورات تمريض تجريبية وابحث حسب الموضوع أو الجهة التعليمية."
};

export default async function CatalogPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  return (
    <>
      <PageHero title={{ ar: "اكتشف الدورات", en: "Explore courses" }} description={{ ar: "فهرس تجريبي لدورات كاملة من مدرسين وأكاديميات مختلفة.", en: "A sample catalog of complete courses from different instructors and academies." }} />
      <CatalogExplorer initialQuery={q} />
    </>
  );
}
