import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { breadcrumbSchema, JsonLd } from "@/components/json-ld";
import { ManagedCourseDetail } from "@/components/managed-course-detail";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createSeoMetadata, SITE_NAME, SITE_URL } from "@/lib/seo";
import type { ManagedCourse } from "@/lib/supabase/types";

type PageProps = { params: Promise<{ slug: string }>; searchParams: Promise<{ enroll?: string }> };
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

export default async function CoursePage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const query = await searchParams;
  const managed = await getPublishedCourse(slug);
  if (!managed) notFound();
  {
    const supabase = await createClient();
    const user = await getCurrentUser();
    const isStudent = Boolean(user?.roles.includes("student"));
    let isEnrolled = false;
    let firstLessonSlug: string | null = null;
    if (isStudent && user) {
      const { data: enrollment } = await supabase
        .from("course_enrollments")
        .select("id")
        .eq("course_id", managed.id)
        .eq("student_id", user.id)
        .in("status", ["active", "completed"])
        .limit(1)
        .maybeSingle();
      isEnrolled = Boolean(enrollment);
      if (isEnrolled) {
        const { data: sectionRows } = await supabase
          .from("course_sections")
          .select("id")
          .eq("course_id", managed.id)
          .order("position", { ascending: true })
          .limit(500);
        const sectionIds = (sectionRows ?? []).map((section) => section.id);
        if (sectionIds.length) {
          const { data: lessonRows } = await supabase
            .from("course_lessons")
            .select("slug")
            .in("section_id", sectionIds)
            .eq("status", "published")
            .order("position", { ascending: true })
            .limit(1);
          firstLessonSlug = lessonRows?.[0]?.slug ?? null;
        }
      }
    }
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
    // Published assignments (assignments_public_read: published assignment
    // of a published course). Students see their own submissions alongside
    // (submissions_self_read); other visitors see the assignments only.
    const { data: publishedAssignments } = await supabase.from("assignments").select("id,title_ar,title_en,due_at,allow_resubmission").eq("course_id", managed.id).eq("status", "published").order("created_at", { ascending: false }).limit(50);
    const assignmentIds = (publishedAssignments ?? []).map((row) => row.id);
    const { data: myAssignmentSubmissions } = isStudent && user && assignmentIds.length
      ? await supabase.from("assignment_submissions").select("id,assignment_id,attempt_number,status,grade,submitted_at").eq("student_id", user.id).in("assignment_id", assignmentIds).order("attempt_number", { ascending: false }).limit(200)
      : { data: [] as never[] };
    return (
      <>
        <JsonLd data={structuredData} />
        <ManagedCourseDetail course={managed} exams={publishedExams ?? []} assignments={publishedAssignments ?? []} assignmentSubmissions={myAssignmentSubmissions ?? []} enrollment={{ isSignedIn: Boolean(user), isStudent, isEnrolled }} firstLessonSlug={firstLessonSlug} enrollStatus={query.enroll ?? ""} />
      </>
    );
  }
}
