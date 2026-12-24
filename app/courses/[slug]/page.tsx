import { cache } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { breadcrumbSchema, JsonLd } from "@/components/json-ld";
import { ManagedCourseDetail } from "@/components/managed-course-detail";
import { getCurrentUser } from "@/lib/auth";
import { loadCourseNav } from "@/lib/course-progress";
import { createClient } from "@/lib/supabase/server";
import { createSeoMetadata, SITE_NAME, SITE_URL } from "@/lib/seo";
import type { ManagedCourse } from "@/lib/supabase/types";
import { enrichCourses } from "@/lib/public-courses";

type PageProps = { params: Promise<{ slug: string }>; searchParams: Promise<{ enroll?: string }> };
export const dynamic = "force-dynamic";

// Batch 16: generateMetadata and the page both need the course row —
// cache() dedupes them into one query per request.
const getPublishedCourse = cache(async (slug: string) => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("courses")
    .select("id,title_ar,title_en,slug,description_ar,description_en,category_ar,category_en,level_ar,level_en,status,created_at,updated_at")
    .eq("slug", slug)
    .eq("status", "published")
    .maybeSingle();
  return data as ManagedCourse | null;
});

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const path = `/courses/${slug}`;
  const managed = await getPublishedCourse(slug);
  if (!managed) {
    // Soft-404 fix (audit 2026-12-24): the page already called
    // notFound(), but the sibling loading.tsx streams a 200 shell before
    // the page resolves, so unknown slugs answered 200. Metadata is
    // resolved before streaming starts, so notFound() here returns a
    // real 404 status.
    notFound();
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
    // Batch 16: the session check and the sections query are
    // independent — run them together, one round-trip instead of two.
    const [user, { data: sectionRows }] = await Promise.all([
      getCurrentUser(),
      supabase
        .from("course_sections")
        .select("id,title_ar,title_en,position")
        .eq("course_id", managed.id)
        .order("position", { ascending: true })
        .limit(500)
    ]);
    const isStudent = Boolean(user?.roles.includes("student"));
    const studentId = isStudent && user ? user.id : null;
    // Public content — the same list every visitor sees, BEFORE enrollment:
    // sections, published lessons, published exams. After migration
    // 20261201090000 (EXECUTE on private.is_admin() for anon) these read
    // fine for signed-out visitors; on any read failure the lists come
    // back empty and the content section hides itself. The nav also gives
    // the correctly ordered first lesson (sections by position, then
    // lessons by position — the old query ordered lessons by position
    // alone and could pick a later section's lesson first).
    const sectionIds = (sectionRows ?? []).map((section) => section.id);
    const [{ data: lessonRows }, { data: examRows }, { data: enrollment }] = await Promise.all([
      sectionIds.length
        ? supabase
            .from("course_lessons")
            // checklist is selected ONLY so loadCourseNav can count items
            // server-side (totals/progress for every visitor). Item texts
            // must never reach the client: buildCourseNav copies explicit
            // fields only (audit H2) — do not pass lessonRows to any
            // client component.
            .select("id,section_id,slug,title_ar,title_en,position,duration_minutes,checklist")
            .in("section_id", sectionIds)
            .eq("status", "published")
            .order("position", { ascending: true })
            .limit(500)
        : Promise.resolve({ data: [] as never[] }),
      supabase
        .from("exams")
        .select("id,lesson_id,title_ar,title_en,duration_minutes,pass_percent")
        .eq("course_id", managed.id)
        .eq("status", "published")
        .order("created_at", { ascending: false })
        .limit(50),
      studentId
        ? supabase
            .from("course_enrollments")
            .select("id")
            .eq("course_id", managed.id)
            .eq("student_id", studentId)
            .in("status", ["active", "completed"])
            .limit(1)
            .maybeSingle()
        : Promise.resolve({ data: null })
    ]);
    const isEnrolled = Boolean(enrollment);
    const nav = await loadCourseNav(supabase, sectionRows ?? [], lessonRows ?? [], examRows ?? [], studentId, null);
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

    // Batch 18 academy attribution: when this course is linked to a
    // public academy (course_academies → academies), the course page
    // shows «منشورة عن طريق» + the academy name. Until the academy row
    // and its read policies exist, the query returns nothing (or is
    // blocked by RLS) and the line simply does not render — the page
    // must never break over attribution.
    const NON_PUBLIC_ACADEMY_STATUSES = new Set(["draft", "archived", "suspended", "hidden", "disabled"]);
    let academy: { slug: string; name_ar: string; name_en: string } | null = null;
    try {
      const { data: linkRows } = await supabase
        .from("course_academies")
        .select("academy_id")
        .eq("course_id", managed.id)
        .limit(10);
      const academyIds = [...new Set((linkRows ?? []).map((row) => row.academy_id as string))];
      if (academyIds.length > 0) {
        const { data: academyRows } = await supabase
          .from("academies")
          .select("id,slug,name_ar,name_en,status")
          .in("id", academyIds)
          .limit(10);
        const publicAcademy = (academyRows ?? []).find((row) => {
          const status = typeof row.status === "string" ? row.status.toLowerCase() : "";
          return row.slug && (!status || !NON_PUBLIC_ACADEMY_STATUSES.has(status));
        });
        if (publicAcademy) {
          academy = {
            slug: String(publicAcademy.slug),
            name_ar: String(publicAcademy.name_ar ?? ""),
            name_en: String(publicAcademy.name_en ?? "")
          };
        }
      }
    } catch {
      academy = null;
    }

    // Published assignments (assignments_public_read: published assignment
    // of a published course). Students see their own submissions alongside
    // (submissions_self_read); other visitors see the assignments only.
    const { data: publishedAssignments } = await supabase.from("assignments").select("id,title_ar,title_en,due_at,allow_resubmission").eq("course_id", managed.id).eq("status", "published").order("created_at", { ascending: false }).limit(50);
    const assignmentIds = (publishedAssignments ?? []).map((row) => row.id);
    const { data: myAssignmentSubmissions } = isStudent && user && assignmentIds.length
      ? await supabase.from("assignment_submissions").select("id,assignment_id,attempt_number,status,grade,submitted_at").eq("student_id", user.id).in("assignment_id", assignmentIds).order("attempt_number", { ascending: false }).limit(200)
      : { data: [] as never[] };
    // Batch 22: related = other published courses (real), rich cards.
    const { data: relatedRows } = await supabase
      .from("courses")
      .select("id,title_ar,title_en,slug,description_ar,description_en,category_ar,category_en,level_ar,level_en,status,created_at,updated_at")
      .eq("status", "published")
      .neq("id", managed.id)
      .order("created_at", { ascending: false })
      .limit(3);
    const relatedCourses = await enrichCourses(supabase, (relatedRows ?? []) as ManagedCourse[]);
    return (
      <>
        <JsonLd data={structuredData} />
        <ManagedCourseDetail relatedCourses={relatedCourses} course={managed} academy={academy} exams={examRows ?? []} assignments={publishedAssignments ?? []} assignmentSubmissions={myAssignmentSubmissions ?? []} enrollment={{ isSignedIn: Boolean(user), isStudent, isEnrolled }} firstLessonSlug={firstLessonSlug} enrollStatus={query.enroll ?? ""} nav={nav} />
      </>
    );
  }
}
