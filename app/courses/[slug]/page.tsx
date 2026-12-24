import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { breadcrumbSchema, JsonLd } from "@/components/json-ld";
import { ManagedCourseDetail } from "@/components/managed-course-detail";
import { getCurrentUser } from "@/lib/auth";
import { loadCourseNav } from "@/lib/course-progress";
import { getPublicCourseStructure } from "@/lib/course-structure";
import { createClient } from "@/lib/supabase/server";
import { createSeoMetadata, SITE_NAME, SITE_URL } from "@/lib/seo";

type PageProps = { params: Promise<{ slug: string }>; searchParams: Promise<{ enroll?: string }> };
// Per-user enrollment/progress state keeps the page dynamic, but the
// public structure comes from the 60s cache (lib/course-structure.ts),
// so a guest request runs zero structure queries and a student request
// runs only the user-state wave below. Batch 25.
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const path = `/courses/${slug}`;
  const structure = await getPublicCourseStructure(slug);
  if (!structure) {
    // Soft-404 fix (audit 2026-12-24): metadata resolves before the
    // sibling loading.tsx streams its 200 shell, so notFound() here
    // returns a real 404 status.
    notFound();
  }
  const managed = structure.course;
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
  // Public structure (cached) and the session check are independent.
  const [structure, user] = await Promise.all([getPublicCourseStructure(slug), getCurrentUser()]);
  if (!structure) notFound();
  const managed = structure.course;
  const isStudent = Boolean(user?.roles.includes("student"));
  const studentId = isStudent && user ? user.id : null;

  // User state only — one parallel wave. Guests skip it entirely.
  let isEnrolled = false;
  let assignmentSubmissions: {
    id: string;
    assignment_id: string;
    attempt_number: number;
    status: string;
    grade: number | null;
    submitted_at: string;
  }[] = [];
  let nav;
  if (studentId && user) {
    const supabase = await createClient();
    const assignmentIds = structure.assignments.map((row) => row.id);
    const [{ data: enrollment }, { data: submissions }, loadedNav] = await Promise.all([
      supabase
        .from("course_enrollments")
        .select("id")
        .eq("course_id", managed.id)
        .eq("student_id", studentId)
        .in("status", ["active", "completed"])
        .limit(1)
        .maybeSingle(),
      assignmentIds.length
        ? supabase
            .from("assignment_submissions")
            .select("id,assignment_id,attempt_number,status,grade,submitted_at")
            .eq("student_id", user.id)
            .in("assignment_id", assignmentIds)
            .order("attempt_number", { ascending: false })
            .limit(200)
        : Promise.resolve({ data: [] as never[] }),
      loadCourseNav(supabase, structure.sections, structure.lessons, structure.exams, studentId, null)
    ]);
    isEnrolled = Boolean(enrollment);
    assignmentSubmissions = (submissions ?? []) as typeof assignmentSubmissions;
    nav = loadedNav;
  } else {
    nav = await loadCourseNav(null, structure.sections, structure.lessons, structure.exams, null, null);
  }

  const firstLessonSlug = isEnrolled ? nav.sections[0]?.lessons[0]?.slug ?? null : null;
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

  return (
    <>
      <JsonLd data={structuredData} />
      <ManagedCourseDetail relatedCourses={structure.relatedCourses} course={managed} academy={structure.academy} exams={structure.exams} assignments={structure.assignments} assignmentSubmissions={assignmentSubmissions} enrollment={{ isSignedIn: Boolean(user), isStudent, isEnrolled }} firstLessonSlug={firstLessonSlug} enrollStatus={query.enroll ?? ""} nav={nav} />
    </>
  );
}
