import type { Metadata } from "next";
import { HomeContent } from "@/components/home-content";
import { createPublicClient } from "@/lib/supabase/public";
import { seoMetadataForPage } from "@/lib/site-settings";
import { getPublishedSiteSettingsCached } from "@/lib/site-settings-server";
import type { ManagedCourse } from "@/lib/supabase/types";
import { enrichCourses } from "@/lib/public-courses";
import { categoryTiles, sortCourses } from "@/lib/course-cards";

export function generateMetadata(): Promise<Metadata> {
  return seoMetadataForPage("home", {
    title: "تعليم التمريض والدورات الصحية",
    description: "منصة Nurse Academy المجانية لتعليم التمريض: تصفح الدورات المنشورة والأكاديميات والمدرسين، وسجّل مجانًا لمتابعة تعلّمك.",
    path: "/",
    keywords: ["تعليم التمريض", "دورات تمريض مجانية", "أكاديميات تمريض"]
  });
}

// ISR like the catalog (Batch 21, audit H4): the homepage is the same
// public content for every guest, so it is cached for 60s instead of
// re-rendered (auth + 2 DB queries) on every visit. Batch 25 (Ahmed):
// signed-in users are NOT redirected away — home stays home, the
// dashboard is reached via «لوحتي». The CMS published settings
// already read through the cookie-free public client, and the
// announcement bar is a client component, so both keep working — a CMS
// publish or new course appears here within a minute.
export const revalidate = 60;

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
  // Public homepage. All numbers below come from live queries; nothing
  // is invented. A failed query surfaces as an honest error state in
  // HomeContent, never as substitute numbers. The cookie-free public
  // client reads as anon — exactly what these queries already ran as,
  // since signed-in users were redirected away before reaching them.
  const supabase = createPublicClient();
  const [{ data: courses, error: coursesError, count: publishedCourseCount }, { data: academyRows, error: academiesError }] =
    await Promise.all([
      supabase
        .from("courses")
        .select("id,title_ar,title_en,slug,description_ar,description_en,category_ar,category_en,level_ar,level_en,status,created_at,updated_at", { count: "exact" })
        .eq("status", "published")
        .order("created_at", { ascending: false })
        .limit(100),
      // Explicit columns only: academies was built live outside Git, but
      // these columns were confirmed live 2026-11-30 (batch 2 report §2).
      // It is absent from the generated DB types, so the row shape is
      // stated explicitly here (values are coerced with String() below).
      supabase
        .from("academies")
        .select("id,slug,name_ar,name_en,description_ar,description_en,status")
        .order("name_ar", { ascending: true })
        .limit(100) as unknown as Promise<{
          data: Array<Record<string, unknown>> | null;
          error: unknown;
        }>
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

  // Batch 22: real lessons/exams counts + academy per course, category
  // tiles from real categories. Featured = most real content first.
  const enriched = await enrichCourses(supabase, (courses ?? []) as ManagedCourse[]);
  const featured = sortCourses(enriched, "featured", "ar").slice(0, 6);
  const totalLessons = enriched.every((c) => c.lessonsCount !== null)
    ? enriched.reduce((sum, c) => sum + (c.lessonsCount ?? 0), 0) : null;
  const totalExams = enriched.every((c) => c.examsCount !== null)
    ? enriched.reduce((sum, c) => sum + (c.examsCount ?? 0), 0) : null;
  const settings = await getPublishedSiteSettingsCached();
  return (
    <>
      <HomeContent
        hero={settings.hero}
        sections={settings.sections}
        managedCourses={featured}
        categories={categoryTiles(enriched)}
        totalLessons={coursesError ? null : totalLessons}
        totalExams={coursesError ? null : totalExams}
        coursesLoadError={Boolean(coursesError)}
        publishedCourseCount={publishedCourseCount ?? null}
        publishedAcademyCount={academiesError ? null : publicAcademies.length}
        academiesLoadError={Boolean(academiesError)}
        featuredAcademies={featuredAcademies}
      />
    </>
  );
}
