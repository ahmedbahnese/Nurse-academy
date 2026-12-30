import type { Metadata } from "next";
import { PageHero } from "@/components/page-hero";
import { InstructorsDirectory, type InstructorSummary } from "@/components/instructors-directory";
import { createPublicClient } from "@/lib/supabase/public";
import { seoMetadataForPage } from "@/lib/site-settings";

export function generateMetadata(): Promise<Metadata> {
  return seoMetadataForPage("instructors", {
  title: "مدرسو التمريض والدورات التعليمية",
  description: "دليل ملفات المدرسين العامة المنشورة في Nurse Academy.",
  path: "/instructors",
  keywords: ["مدرسو تمريض", "تعليم التمريض"]
});
}

// Batch 31: public-only page — cookie-free client + ISR (was force-dynamic).
export const revalidate = 300;

/**
 * Instructors directory: teachers who have published courses.
 *
 * Read path — staged migration 20261130110000 adds the SECURITY DEFINER
 * RPC list_public_teachers(), which returns ONLY teacher id + display
 * name + published-course titles (never emails). The page calls the RPC
 * first; when it does not exist yet (migration not applied) it falls back
 * to direct queries. Batch 31: this page now uses the cookie-free
 * public client for ISR, so the fallback runs as anon (profiles and
 * course_teachers are self-or-admin only) and returns zero rows —
 * the old signed-in-admin fallback view is gone by design, since a
 * cached page must never contain one visitor's privileged view.
 * In that case the page shows its honest
 * "not available yet" state instead of inventing names.
 * Names only are ever selected — email addresses are never read.
 */
export default async function InstructorsPage() {
  const supabase = createPublicClient();

  // Preferred path: the public RPC (works for visitors once migration
  // 20261130110000 is applied).
  const { data: rpcRows, error: rpcError } = await supabase.rpc("list_public_teachers");
  if (!rpcError && Array.isArray(rpcRows) && rpcRows.length > 0) {
    const byTeacher = new Map<string, InstructorSummary>();
    for (const row of rpcRows as { teacher_id: string; display_name: string; course_id: string; course_title_ar: string; course_title_en: string; course_slug: string }[]) {
      const teacherId = String(row.teacher_id ?? "");
      const name = String(row.display_name ?? "").trim();
      if (!teacherId || !name) continue;
      const entry = byTeacher.get(teacherId) ?? { id: teacherId, display_name: name, courses: [] };
      const courseId = String(row.course_id ?? "");
      if (courseId && !entry.courses.some((item) => item.id === courseId)) {
        entry.courses.push({
          id: courseId,
          title_ar: String(row.course_title_ar ?? ""),
          title_en: String(row.course_title_en ?? ""),
          slug: String(row.course_slug ?? "")
        });
      }
      byTeacher.set(teacherId, entry);
    }
    const instructors = [...byTeacher.values()]
      .filter((instructor) => instructor.courses.length > 0)
      .map((instructor) => ({
        ...instructor,
        courses: [...instructor.courses].sort((a, b) => a.title_ar.localeCompare(b.title_ar, "ar"))
      }))
      .sort((a, b) => a.display_name.localeCompare(b.display_name, "ar"));
    return (
      <>
        <PageHero
          title={{ ar: "المدرسون", en: "Instructors" }}
          description={{ ar: "يعرض هذا الدليل ملفات المدرسين العامة المنشورة والمصرح بها فقط.", en: "This directory shows only published and authorized public instructor profiles." }}
        />
        <InstructorsDirectory instructors={instructors} loadError={false} directoryUnavailable={instructors.length === 0} />
      </>
    );
  }

  // Fallback (RPC missing — migration not applied yet): direct queries
  // as anon; zero rows and the honest unavailable state below.
  const { data: publishedCourses, error: coursesError } = await supabase
    .from("courses")
    .select("id,title_ar,title_en,slug")
    .eq("status", "published")
    .order("title_ar", { ascending: true })
    .limit(500);

  let instructors: InstructorSummary[] = [];
  let directoryUnavailable = false;
  if (!coursesError && publishedCourses?.length) {
    const courseIds = publishedCourses.map((course) => String(course.id));
    const { data: assignments, error: assignmentsError } = await supabase
      .from("course_teachers")
      .select("course_id,teacher_id")
      .in("course_id", courseIds)
      .limit(5000);

    if (assignmentsError || !assignments?.length) {
      // No readable assignments: either no teacher is assigned yet, or
      // RLS hides the rows from this viewer (the common visitor case).
      directoryUnavailable = !assignmentsError && !assignments?.length && publishedCourses.length > 0;
    } else {
      const teacherIds = [...new Set(assignments.map((row) => String(row.teacher_id)))];
      // Names only — email is never selected.
      const { data: profiles, error: profilesError } = await supabase
        .from("profiles")
        .select("id,display_name")
        .in("id", teacherIds)
        .limit(500);
      if (profilesError || !profiles?.length) {
        directoryUnavailable = true;
      } else {
        const byId = new Map(profiles.map((profile) => [String(profile.id), String(profile.display_name ?? "").trim()]));
        const coursesByTeacher = new Map<string, { id: string; title_ar: string; title_en: string; slug: string }[]>();
        for (const row of assignments) {
          const teacherId = String(row.teacher_id);
          const course = publishedCourses.find((item) => String(item.id) === String(row.course_id));
          if (!course) continue;
          const list = coursesByTeacher.get(teacherId) ?? [];
          if (!list.some((item) => item.id === String(course.id))) {
            list.push({ id: String(course.id), title_ar: String(course.title_ar ?? ""), title_en: String(course.title_en ?? ""), slug: String(course.slug ?? "") });
          }
          coursesByTeacher.set(teacherId, list);
        }
        instructors = teacherIds
          .map((teacherId) => ({
            id: teacherId,
            display_name: byId.get(teacherId) ?? "",
            courses: (coursesByTeacher.get(teacherId) ?? []).sort((a, b) => a.title_ar.localeCompare(b.title_ar, "ar"))
          }))
          .filter((instructor) => instructor.display_name && instructor.courses.length > 0)
          .sort((a, b) => a.display_name.localeCompare(b.display_name, "ar"));
        if (!instructors.length) directoryUnavailable = true;
      }
    }
  }

  return (
    <>
      <PageHero
        title={{ ar: "المدرسون", en: "Instructors" }}
        description={{ ar: "يعرض هذا الدليل ملفات المدرسين العامة المنشورة والمصرح بها فقط.", en: "This directory shows only published and authorized public instructor profiles." }}
      />
      <InstructorsDirectory
        instructors={instructors}
        loadError={Boolean(coursesError)}
        directoryUnavailable={directoryUnavailable}
      />
    </>
  );
}
