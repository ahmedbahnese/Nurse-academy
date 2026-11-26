import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { breadcrumbSchema, JsonLd } from "@/components/json-ld";
import { ManagedCourseDetail } from "@/components/managed-course-detail";
import { createClient } from "@/lib/supabase/server";
import { createSeoMetadata, SITE_NAME, SITE_URL } from "@/lib/seo";
import type { ManagedCourse } from "@/lib/supabase/types";

type PageProps = { params: Promise<{ slug: string }> };
export const dynamic = "force-dynamic";

async function getPublishedCourse(slug: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("courses")
    .select("id,title_ar,title_en,slug,description_ar,description_en,category_ar,category_en,level_ar,level_en,status,created_at,updated_at")
    .eq("slug", slug)
    .eq("status", "published")
    .maybeSingle();
  return data as ManagedCourse | null;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const path = `/courses/${slug}`;
  const managed = await getPublishedCourse(slug);
  if (!managed) {
    return createSeoMetadata({
      title: "الدورة غير موجودة",
      description: "لا يوجد سجل دورة منشور بهذا الرابط.",
      path,
      index: false,
      follow: false,
      canonical: false,
      includeSocial: false
    });
  }

  const title = managed.title_ar || managed.title_en;
  const description = managed.description_ar || managed.description_en || `اكتشف تفاصيل دورة ${title} المنشورة في كتالوج Nurse Academy.`;
  return createSeoMetadata({
    title: `دورة تمريض: ${title}`,
    description,
    path,
    keywords: ["دورة تمريض منشورة", managed.category_ar, managed.category_en].filter(Boolean),
    openGraphType: "article"
  });
}

export default async function CoursePage({ params }: PageProps) {
  const { slug } = await params;
  const managed = await getPublishedCourse(slug);
  if (!managed) notFound();
  {
    const supabase = await createClient();
    const courseUrl = `${SITE_URL}/courses/${managed.slug}`;
    const courseName = managed.title_ar || managed.title_en;
    const description = managed.description_ar || managed.description_en || `دورة منشورة في كتالوج ${SITE_NAME}.`;
    const structuredData = {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "Course",
          "@id": `${courseUrl}#course`,
          name: courseName,
          ...(managed.title_en ? { alternateName: managed.title_en } : {}),
          description,
          url: courseUrl,
          inLanguage: ["ar", "en"],
          provider: {
            "@type": "EducationalOrganization",
            "@id": `${SITE_URL}/#organization`,
            name: SITE_NAME,
            url: SITE_URL
          }
        },
        breadcrumbSchema([
          { name: "الرئيسية", url: SITE_URL },
          { name: "الدورات", url: `${SITE_URL}/catalog` },
          { name: courseName, url: courseUrl }
        ])
      ]
    };

    const { data: publishedExams } = await supabase.from("exams").select("id,title_ar,title_en,duration_minutes,pass_percent").eq("course_id", managed.id).eq("status", "published").order("created_at", { ascending: false }).limit(50);
    return (
      <>
        <JsonLd data={structuredData} />
        <ManagedCourseDetail course={managed} exams={publishedExams ?? []} />
      </>
    );
  }
}
