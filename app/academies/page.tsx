import type { Metadata } from "next";
import { PageHero } from "@/components/page-hero";
import { AcademiesDirectory, type AcademySummary } from "@/components/academies-directory";
import { createPublicClient } from "@/lib/supabase/public";
import { seoMetadataForPage } from "@/lib/site-settings";

export function generateMetadata(): Promise<Metadata> {
  return seoMetadataForPage("academies", {
  title: "أكاديميات التمريض والتعليم الصحي",
  description: "دليل ملفات الأكاديميات العامة المنشورة في Nurse Academy.",
  path: "/academies",
  keywords: ["أكاديميات تمريض", "التعليم الصحي"]
});
}

// Batch 31: public-only page — cookie-free client + ISR (was force-dynamic).
export const revalidate = 300;

// Academy statuses that are never public (same rule as the academy
// detail page in app/academies/[slug]/page.tsx).
const NON_PUBLIC_STATUSES = new Set(["draft", "archived", "suspended", "hidden", "disabled"]);

export default async function AcademiesPage() {
  const supabase = createPublicClient();
  // Explicit columns only: these were confirmed live 2026-11-30
  // (batch 2 report §2). No logo/cover columns exist.
  const { data, error } = await supabase
    .from("academies")
    .select("id,slug,name_ar,name_en,description_ar,description_en,status")
    .order("name_ar", { ascending: true })
    .limit(200);

  // Published-course counts per academy, best effort: course_academies
  // has no read policy in Git, so this may legitimately return nothing
  // for visitors. A missing count is shown as no count — never as zero.
  let courseCounts: Record<string, number> = {};
  if (!error && data?.length) {
    const academyIds = data.map((row) => String(row.id));
    const { data: links, error: linksError } = await supabase
      .from("course_academies")
      .select("academy_id,course_id")
      .in("academy_id", academyIds)
      .limit(5000);
    if (!linksError && links) {
      const counts: Record<string, number> = {};
      for (const link of links) {
        const key = String(link.academy_id);
        counts[key] = (counts[key] ?? 0) + 1;
      }
      courseCounts = counts;
    }
  }

  const academies: AcademySummary[] = (data ?? [])
    .filter((row) => {
      const status = typeof row.status === "string" ? row.status.toLowerCase() : "";
      return !status || !NON_PUBLIC_STATUSES.has(status);
    })
    .map((row) => ({
      id: String(row.id),
      slug: String(row.slug ?? ""),
      name_ar: String(row.name_ar ?? ""),
      name_en: String(row.name_en ?? ""),
      description_ar: String(row.description_ar ?? ""),
      description_en: String(row.description_en ?? "")
    }))
    .filter((academy) => academy.slug && (academy.name_ar || academy.name_en));

  return (
    <>
      <PageHero
        title={{ ar: "الأكاديميات", en: "Academies" }}
        description={{ ar: "يعرض هذا الدليل ملفات الأكاديميات العامة المنشورة والمصرح بها فقط.", en: "This directory shows only published and authorized public academy profiles." }}
      />
      <AcademiesDirectory academies={academies} loadError={Boolean(error)} courseCounts={courseCounts} />
    </>
  );
}
