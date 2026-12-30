import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { loadCourseNav } from "@/lib/course-progress";
import { getPublicCourseStructure } from "@/lib/course-structure";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

// Per-user course state for the ISR guest shell (Batch 31C).
//
// app/courses/[slug]/page.tsx is now a 60s ISR shell identical for
// every visitor (no cookies/searchParams server-side), so the state
// that used to make it dynamic — signed-in/student/enrolled, the
// student's assignment submissions, nav progress (✓ rows) and the
// continue-learning lesson — is fetched after hydration from here by
// components/course-user-state.tsx. The queries are the exact ones
// the old dynamic page ran, in the same single parallel wave.
//
// Guests and signed-in non-students answer without touching the
// course structure at all (the shell already carries the guest nav);
// only a student pays structure (60s cache) + the user-state wave.
// Identity answers are never HTTP-cached (same rule as /api/me).
const HEADERS = { "Cache-Control": "private, no-store" };

type AssignmentSubmission = {
  id: string;
  assignment_id: string;
  attempt_number: number;
  status: string;
  grade: number | null;
  submitted_at: string;
};

function stateResponse(enrollment: { isSignedIn: boolean; isStudent: boolean; isEnrolled: boolean }) {
  return NextResponse.json(
    {
      enrollment,
      assignmentSubmissions: [] as AssignmentSubmission[],
      // null nav = keep the guest nav already in the shell.
      nav: null,
      firstLessonSlug: null
    },
    { headers: HEADERS }
  );
}

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await params;
    const user = await getCurrentUser();
    if (!user) return stateResponse({ isSignedIn: false, isStudent: false, isEnrolled: false });
    const isStudent = user.roles.includes("student");
    if (!isStudent) return stateResponse({ isSignedIn: true, isStudent: false, isEnrolled: false });

    const structure = await getPublicCourseStructure(slug);
    if (!structure) return NextResponse.json({ error: "not-found" }, { status: 404, headers: HEADERS });
    const managed = structure.course;

    const supabase = await createClient();
    const assignmentIds = structure.assignments.map((row) => row.id);
    const [{ data: enrollment }, { data: submissions }, nav] = await Promise.all([
      supabase
        .from("course_enrollments")
        .select("id")
        .eq("course_id", managed.id)
        .eq("student_id", user.id)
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
      loadCourseNav(supabase, structure.sections, structure.lessons, structure.exams, user.id, null)
    ]);
    const isEnrolled = Boolean(enrollment);
    return NextResponse.json(
      {
        enrollment: { isSignedIn: true, isStudent: true, isEnrolled },
        assignmentSubmissions: (submissions ?? []) as AssignmentSubmission[],
        nav,
        firstLessonSlug: isEnrolled ? nav.sections[0]?.lessons[0]?.slug ?? null : null
      },
      { headers: HEADERS }
    );
  } catch {
    // Fail-open like /api/me: the client keeps the guest shell.
    return NextResponse.json({ error: "state-unavailable" }, { status: 500, headers: HEADERS });
  }
}
