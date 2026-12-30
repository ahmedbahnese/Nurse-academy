import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { PageHero } from "@/components/page-hero";
import { AcademyCourseWindows, type AcademyCourse } from "@/components/academy-course-windows";
import { breadcrumbSchema, JsonLd } from "@/components/json-ld";
import { createPublicClient } from "@/lib/supabase/public";
import { sortCoursesByPhase } from "@/lib/course-order";
import { createSeoMetadata, SITE_URL } from "@/lib/seo";

type PageProps = { params: Promise<{ slug: string }> };
// Batch 31: public-only page — cookie-free client + ISR (was force-dynamic).
export const revalidate = 300;
// ISR for dynamic params: generate on first hit, cache 300s (Batch 31).
export function generateStaticParams() { return []; }

// The academies table was built in live Supabase outside Git, so its exact
// column list is not in the repo. Read the whole row and pick public fields
// defensively instead of selecting named columns that may not exist.
type AcademyRow = Record<string, unknown>;

function rowText(row: AcademyRow, ...keys: string[]): string {
  for (const key of keys) {
    const value = row[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

const NON_PUBLIC_STATUSES = new Set(["draft", "archived", "suspended", "hidden", "disabled"]);

async function getAcademy(slug: string) {
  const supabase = createPublicClient();
  const { data } = await supabase.from("academies").select("*").eq("slug", slug).maybeSingle();
  const row = (data ?? null) as AcademyRow | null;
  if (!row) return null;
  const status = rowText(row, "status").toLowerCase();
  if (status && NON_PUBLIC_STATUSES.has(status)) return null;
  return row;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const path = `/academies/${slug}`;
  const academy = await getAcademy(slug);
  if (!academy) {
    return createSeoMetadata({
      title: "الأكاديمية غير موجودة",
      description: "لا يوجد ملف أكاديمية عام منشور بهذا الرابط.",
      path,
      index: false,
      follow: false,
      canonical: false,
      includeSocial: false
    });
  }
  const name = rowText(academy, "name_ar", "title_ar", "name_en", "title_en");
  const description = rowText(academy, "description_ar", "description_en") || `الملف العام لأكاديمية ${name} في Nurse Academy.`;
  return createSeoMetadata({
    title: `أكاديمية: ${name}`,
    description,
    path,
    keywords: ["أكاديميات تمريض", "التعليم الصحي"]
  });
}

export default async function AcademyPage({ params }: PageProps) {
  const { slug } = await params;
  const academy = await getAcademy(slug);
  if (!academy) notFound();

  const nameAr = rowText(academy, "name_ar", "title_ar") || rowText(academy, "name_en", "title_en");
  const nameEn = rowText(academy, "name_en", "title_en") || nameAr;
  const descriptionAr = rowText(academy, "description_ar");
  const descriptionEn = rowText(academy, "description_en");
  const academyUrl = `${SITE_URL}/academies/${slug}`;
  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "EducationalOrganization",
        "@id": `${academyUrl}#academy`,
        name: nameAr || nameEn,
        ...(nameEn && nameEn !== nameAr ? { alternateName: nameEn } : {}),
        description: descriptionAr || descriptionEn || undefined,
        url: academyUrl
      },
      breadcrumbSchema([
        { name: "الرئيسية", url: SITE_URL },
        { name: "الأكاديميات", url: `${SITE_URL}/academies` },
        { name: nameAr || nameEn, url: academyUrl }
      ])
    ]
  };

  const supabase = createPublicClient();
  const academyId = typeof academy.id === "string" ? academy.id : "";
  let courses: AcademyCourse[] = [];
  if (academyId) {
    const { data: links } = await supabase.from("course_academies").select("course_id").eq("academy_id", academyId).limit(500);
    const courseIds = [...new Set((links ?? []).map((link) => link.course_id).filter((id): id is string => typeof id === "string"))];
    if (courseIds.length) {
      const { data: courseRows } = await supabase
        .from("courses")
        .select("id,title_ar,title_en,description_ar,description_en,slug,category_ar,category_en,level_ar,level_en")
        .in("id", courseIds)
        .eq("status", "published")
        .order("created_at", { ascending: false })
        .limit(500);
      courses = sortCoursesByPhase(courseRows ?? []);
    }
  }

  return (
    <>
      <JsonLd data={structuredData} />
      <PageHero
        title={{ ar: nameAr, en: nameEn }}
        description={{ ar: descriptionAr || "ملف أكاديمية عام في Nurse Academy.", en: descriptionEn || "A public academy profile on Nurse Academy." }}
        parent={{ href: "/academies", ar: "الأكاديميات", en: "Academies" }}
      />
      <section className="section section-tight">
        <div className="container managed-course-facts">
          <article className="detail-card"><span className="section-kicker">ACADEMY PROFILE</span><h2>عن الأكاديمية</h2><p>{descriptionAr || "لم تُضف نبذة لهذه الأكاديمية بعد."}</p>{descriptionEn && <p dir="ltr">{descriptionEn}</p>}</article>
          <aside className="detail-card"><h2>معلومات الأكاديمية</h2><p>الدورات المنشورة: {courses.length}</p></aside>
        </div>
      </section>
      <section className="section section-tight">
        <div className="container">
          <div className="section-heading"><div><span className="section-kicker">COURSES</span><h2>دورات الأكاديمية</h2><p>الدورات المنشورة المرتبطة بهذه الأكاديمية فقط.</p></div></div>
          {courses.length === 0 ? (
            <div className="empty-state"><h2>لا توجد دورات منشورة بعد</h2><p>لم تُربط أي دورة منشورة بهذه الأكاديمية بعد. ستظهر الدورات هنا عندما تُنشر وتُربط بالملف.</p><p dir="ltr">No published courses are linked to this academy yet.</p></div>
          ) : (
            <AcademyCourseWindows courses={courses} />
          )}
        </div>
      </section>
    </>
  );
}
