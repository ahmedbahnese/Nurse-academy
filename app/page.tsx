import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { HomeContent } from "@/components/home-content";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getPublishedSiteSettings, seoMetadataForPage } from "@/lib/site-settings";
import type { ManagedCourse } from "@/lib/supabase/types";

export function generateMetadata(): Promise<Metadata> {
  return seoMetadataForPage("home", {
    title: "تعليم التمريض والدورات الصحية",
    description: "منصة Nurse Academy المجانية لتعليم التمريض: تصفح الدورات المنشورة والأكاديميات والمدرسين، وسجّل مجانًا لمتابعة تعلّمك.",
    path: "/",
    keywords: ["تعليم التمريض", "دورات تمريض مجانية", "أكاديميات تمريض"]
  });
}

export const dynamic = "force-dynamic";

// Academy statuses that are never public (same rule as the academy
// detail page in app/academies/[slug]/page.tsx).
const NON_PUBLIC_STATUSES = new Set(["draft", "archived", "suspended", "hidden", "disabled"]);

export type FeaturedAcademy = {
  id: string;
  slug: string;
  name_ar: string;
  name_en: string;
  description_ar: string;
  description_en: string;
};

export default async function HomePage() {
  const user = await getCurrentUser();
  if (user) {
    if (user.roles.includes("admin")) redirect("/admin");
    if (user.roles.includes("teacher") || user.roles.includes("student")) redirect("/dashboard");
    redirect("/login?error=unauthorized");
  }

  // Visitors see the public homepage. All numbers below come from live
  // queries; nothing is invented. A failed query surfaces as an honest
  // error state in HomeContent, never as substitute numbers.
  const supabase = await createClient();
  const [{ data: courses, error: coursesError, count: publishedCourseCount }, { data: academyRows, error: academiesError }] =
    await Promise.all([
      supabase
        .from("courses")
        .select("id,title_ar,title_en,slug,description_ar,description_en,category_ar,category_en,level_ar,level_en,status,created_at,updated_at", { count: "exact" })
        .eq("status", "published")
        .order("created_at", { ascending: false })
        .limit(6),
      // Explicit columns only: academies was built live outside Git, but
      // these columns were confirmed live 2026-11-30 (batch 2 report §2).
      supabase
        .from("academies")
        .select("id,slug,name_ar,name_en,description_ar,description_en,status")
        .order("name_ar", { ascending: true })
        .limit(100)
    ]);

  const publicAcademies = (academyRows ?? []).filter((row) => {
    const status = typeof row.status === "string" ? row.status.toLowerCase() : "";
    return !status || !NON_PUBLIC_STATUSES.has(status);
  });

  const featuredAcademies: FeaturedAcademy[] = publicAcademies
    .slice(0, 3)
    .map((row) => ({
      id: String(row.id),
      slug: String(row.slug ?? ""),
      name_ar: String(row.name_ar ?? ""),
      name_en: String(row.name_en ?? ""),
      description_ar: String(row.description_ar ?? ""),
      description_en: String(row.description_en ?? "")
    }))
    .filter((academy) => academy.slug && (academy.name_ar || academy.name_en));

  const settings = await getPublishedSiteSettings();
  return (
    <HomeContent
      hero={settings.hero}
      sections={settings.sections}
      managedCourses={(courses ?? []) as ManagedCourse[]}
      coursesLoadError={Boolean(coursesError)}
      publishedCourseCount={publishedCourseCount ?? null}
      publishedAcademyCount={academiesError ? null : publicAcademies.length}
      academiesLoadError={Boolean(academiesError)}
      featuredAcademies={featuredAcademies}
    />
  );
}
