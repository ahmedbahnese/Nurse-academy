import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { breadcrumbSchema, JsonLd } from "@/components/json-ld";
import { CourseUserState, type CourseGuestShellProps } from "@/components/course-user-state";
import { ManagedCourseDetail } from "@/components/managed-course-detail";
import { loadCourseNav } from "@/lib/course-progress";
import { getPublicCourseStructure } from "@/lib/course-structure";
import { createSeoMetadata, SITE_NAME, SITE_URL } from "@/lib/seo";

type PageProps = { params: Promise<{ slug: string }> };
// Batch 31C: guest ISR shell. Nothing here reads the session,
// cookies or searchParams, so the page is identical for every
// visitor and cached for 60s (same freshness as catalog and the
// public-structure cache). Per-user state (enrollment, submissions,
// nav progress) and the ?enroll= notice are layered on after
// hydration by components/course-user-state.tsx via
// /api/courses/[slug]/state; guests with no auth cookie never fetch.
export const revalidate = 60;
// Empty list: no slug is prerendered at build time, but declaring
// generateStaticParams is what makes this dynamic-param route ISR
// (generate on first hit, serve cached for 60s) instead of ƒ
// server-rendered on every request — verified in the build route
// table. Unknown slugs still 404 via generateMetadata below.
export function generateStaticParams(): { slug: string }[] {
  return [];
}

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

export default async function CoursePage({ params }: PageProps) {
  const { slug } = await params;
  const structure = await getPublicCourseStructure(slug);
  if (!structure) notFound();
  const managed = structure.course;
  // Guest nav: no supabase client, no student — pure build over the
  // cached public structure, zero queries.
  const nav = await loadCourseNav(null, structure.sections, structure.lessons, structure.exams, null, null);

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

  const guestShell: CourseGuestShellProps = {
    relatedCourses: structure.relatedCourses,
    course: managed,
    academy: structure.academy,
    exams: structure.exams,
    assignments: structure.assignments,
    nav
  };

  return (
    <>
      <JsonLd data={structuredData} />
      {/* Suspense is required for useSearchParams in the client
          wrapper on a static/ISR page; the fallback is the identical
          guest shell, so first paint never changes shape. */}
      <Suspense fallback={<ManagedCourseDetail {...guestShell} />}>
        <CourseUserState {...guestShell} />
      </Suspense>
    </>
  );
}
