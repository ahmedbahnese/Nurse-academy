"use client";

// Client half of the course ISR shell (Batch 31C).
//
// The server page renders the guest shell (identical for everyone,
// 60s ISR). This wrapper re-renders ManagedCourseDetail with the real
// per-user state once /api/courses/[slug]/state answers, and reads
// the ?enroll= notice client-side (searchParams server-side would
// flip the page dynamic again). The page wraps this in <Suspense>
// with the same guest shell as fallback, as useSearchParams requires.
//
// Guest fast path, same pattern as lib/me-client: no Supabase auth
// cookie in document.cookie means definitively signed out, so guests
// pay no request at all and keep the shell as rendered. With a
// cookie present, enrollmentPending swaps the guest enroll/login CTA
// for a neutral "checking…" until the state lands, so an enrolled
// student never sees (or taps) the wrong CTA. A failed fetch fails
// open to the guest shell, like /api/me.
//
// ManagedCourseDetail is a plain component whose tree is client-safe
// (PageHero/CourseContentList are client components; the rest are
// pure), and its enroll form posts to enrollCourseAction — a
// "use server" action, which client components may import.

import { useEffect, useState, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import {
  ManagedCourseDetail,
  type CourseAcademy,
  type EnrollmentState,
  type MyAssignmentSubmission,
  type PublishedAssignment,
  type PublishedExam
} from "@/components/managed-course-detail";
import { hasSupabaseAuthCookie } from "@/lib/me-client";
import type { CourseCardData } from "@/lib/course-cards";
import type { CourseNav } from "@/lib/course-nav";
import type { ManagedCourse } from "@/lib/supabase/types";

export type CourseGuestShellProps = {
  course: ManagedCourse;
  academy: CourseAcademy | null;
  exams: PublishedExam[];
  assignments: PublishedAssignment[];
  nav: CourseNav;
  relatedCourses: CourseCardData[];
};

type CourseUserState = {
  enrollment: EnrollmentState;
  assignmentSubmissions: MyAssignmentSubmission[];
  nav: CourseNav | null;
  firstLessonSlug: string | null;
};

function parseUserState(data: unknown): CourseUserState | null {
  if (!data || typeof data !== "object") return null;
  const record = data as Record<string, unknown>;
  const enrollment = record.enrollment as Record<string, unknown> | undefined;
  if (
    !enrollment ||
    typeof enrollment.isSignedIn !== "boolean" ||
    typeof enrollment.isStudent !== "boolean" ||
    typeof enrollment.isEnrolled !== "boolean"
  ) {
    return null;
  }
  return {
    enrollment: {
      isSignedIn: enrollment.isSignedIn,
      isStudent: enrollment.isStudent,
      isEnrolled: enrollment.isEnrolled
    },
    assignmentSubmissions: Array.isArray(record.assignmentSubmissions)
      ? (record.assignmentSubmissions as MyAssignmentSubmission[])
      : [],
    nav: record.nav && typeof record.nav === "object" ? (record.nav as CourseNav) : null,
    firstLessonSlug: typeof record.firstLessonSlug === "string" ? record.firstLessonSlug : null
  };
}

// Auth-cookie presence as an external store: server snapshot is
// false (the ISR shell is the guest view), the client snapshot reads
// document.cookie after hydration. No subscription — cookie changes
// arrive with navigations, which remount this wrapper.
function subscribeNever() {
  return () => undefined;
}
function readHasAuthCookie(): boolean {
  try {
    return hasSupabaseAuthCookie(document.cookie);
  } catch {
    return true; // unreadable cookie jar: ask the server
  }
}
function readHasAuthCookieServer(): boolean {
  return false;
}

export function CourseUserState(props: CourseGuestShellProps) {
  const searchParams = useSearchParams();
  const enrollStatus = searchParams.get("enroll") ?? "";
  const slug = props.course.slug;
  const hasAuthCookie = useSyncExternalStore(subscribeNever, readHasAuthCookie, readHasAuthCookieServer);
  const [result, setResult] = useState<{ slug: string; state: CourseUserState | null } | null>(null);
  const userState = result?.slug === slug ? result.state : null;
  const pending = hasAuthCookie && result?.slug !== slug;

  useEffect(() => {
    if (!hasAuthCookie) return;
    const controller = new AbortController();
    fetch(`/api/courses/${encodeURIComponent(slug)}/state`, {
      credentials: "same-origin",
      signal: controller.signal
    })
      .then(async (response) => {
        if (!response.ok) throw new Error(`course state ${response.status}`);
        return parseUserState(await response.json());
      })
      .then((state) => {
        if (!controller.signal.aborted) setResult({ slug, state });
      })
      .catch(() => {
        // Fail open: keep the guest shell (same as /api/me).
        if (!controller.signal.aborted) setResult({ slug, state: null });
      });
    return () => controller.abort();
  }, [slug, hasAuthCookie]);

  return (
    <ManagedCourseDetail
      course={props.course}
      academy={props.academy}
      exams={props.exams}
      assignments={props.assignments}
      relatedCourses={props.relatedCourses}
      assignmentSubmissions={userState?.assignmentSubmissions ?? []}
      enrollment={userState?.enrollment ?? { isSignedIn: false, isStudent: false, isEnrolled: false }}
      enrollmentPending={pending && !userState}
      firstLessonSlug={userState?.firstLessonSlug ?? null}
      enrollStatus={enrollStatus}
      nav={userState?.nav ?? props.nav}
    />
  );
}
