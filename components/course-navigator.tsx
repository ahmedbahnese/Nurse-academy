// Course content navigator — Batch 8.
//
// Replaces the previous/next-only navigation on the lesson page. Modelled
// on the Moodle course view Ahmed showed (screenshot 2026-12-01): every
// section lists its activities as rows — the video lesson, its checklist,
// its exam — each with a type icon, and a green ✓ at the end of every row
// the student has finished. The student opens the course, picks any row,
// and sees at a glance what is done.
//
// - Video row → the lesson page (the video + text).
// - Checklist row → the same lesson page, scrolled to #checklist.
// - Exam row → the same lesson page, scrolled to #exam (the section there
//   shows "start the test", the result, or the locked message).
// Rows only appear for things that exist: no checklist row when the lesson
// has no items, no exam row when it has no published exam. Lesson links
// are prefetched, so moving between lessons feels instant.
//
// Desktop: a sticky sidebar next to the lesson. Mobile: a "محتوى الدورة"
// button that opens the same list in a draggable FloatingWindow.

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { FloatingWindow } from "@/components/floating-window";
import { BilingualText } from "@/components/bilingual-text";
import type { CourseNav, CourseNavLesson } from "@/lib/course-nav";
import { VIDEO_DONE_EVENT, lessonVideoDoneKey } from "@/lib/video-done";
import { onChecklistProgress } from "@/lib/checklist-progress";

export function CourseNavigator({ courseSlug, nav, ar }: { courseSlug: string; nav: CourseNav; ar: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <aside className="course-navigator" aria-label={ar ? "محتوى الدورة" : "Course contents"}>
        <CourseNavigatorList courseSlug={courseSlug} nav={nav} ar={ar} />
      </aside>
      <button type="button" className="course-navigator-open" onClick={() => setOpen(true)}>
        {ar ? "محتوى الدورة" : "Course contents"} · {nav.completedTotal}/{nav.totalLessons}
      </button>
      {open && (
        <FloatingWindow
          title={ar ? "محتوى الدورة" : "Course contents"}
          onClose={() => setOpen(false)}
          closeLabel={ar ? "إغلاق" : "Close"}
          dir={ar ? "rtl" : "ltr"}
          width={480}
        >
          <CourseNavigatorList courseSlug={courseSlug} nav={nav} ar={ar} onNavigate={() => setOpen(false)} />
        </FloatingWindow>
      )}
    </>
  );
}

function TypeIcon({ kind }: { kind: "video" | "checklist" | "exam" }) {
  if (kind === "exam") {
    return (
      <span className="course-navigator-icon is-exam" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="6" y="4" width="12" height="17" rx="2" />
          <path d="M9 4a3 3 0 0 1 6 0" />
          <path d="M9 11h6M9 15h4" />
        </svg>
      </span>
    );
  }
  if (kind === "checklist") {
    return (
      <span className="course-navigator-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="m4 6 1.5 1.5L8 5" />
          <path d="M11 6h9M11 12h9M11 18h9" />
          <path d="m4 12 1.5 1.5L8 11" />
          <path d="m4 18 1.5 1.5L8 17" />
        </svg>
      </span>
    );
  }
  return (
    <span className="course-navigator-icon" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor">
        <path d="M8 5.5v13l11-6.5z" />
      </svg>
    </span>
  );
}

function NavRow({
  href,
  kind,
  title,
  meta,
  done,
  current,
  locked,
  examLocked,
  onNavigate
}: {
  href: string;
  kind: "video" | "checklist" | "exam";
  title: ReactNode;
  meta?: string;
  done: boolean;
  current?: boolean;
  /** Locked rows (visitor is not enrolled): they link to the enroll card
      (#enroll) and show a lock instead of a ✓ — the content is visible
      before enrollment, but the lesson itself only opens after enrolling. */
  locked?: boolean;
  /** Exam row whose checklist is not finished yet (Batch 18): the row
      still links to the lesson's exam section, but shows a lock and the
      remaining checklist count so it does not look openable. */
  examLocked?: boolean;
  onNavigate?: () => void;
}) {
  const router = useRouter();
  const prefetchedRef = useRef(false);
  // Batch 26: rows keep prefetch={false} (prefetching every lesson
  // stormed the server, Batch 24), but the tapped lesson starts
  // loading at touch-down / hover instead of at click — a head start
  // of one tap duration with zero speculative traffic for other rows.
  const prefetchOnIntent = () => {
    if (locked || current || prefetchedRef.current) return;
    prefetchedRef.current = true;
    router.prefetch(href.split("#")[0]);
  };
  return (
    <li className={current ? "is-current" : ""}>
      <Link prefetch={false} href={locked ? "#enroll" : href} onClick={onNavigate} onPointerDown={prefetchOnIntent} onMouseEnter={prefetchOnIntent} aria-current={current ? "page" : undefined}>
        <TypeIcon kind={kind} />
        <span className="course-navigator-title">{title}</span>
        {meta && <span className="course-navigator-duration">{meta}</span>}
        {locked || examLocked ? (
          <span className="course-navigator-lock" aria-label="🔒">
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <rect x="5" y="11" width="14" height="9" rx="2" />
              <path d="M8 11V7a4 4 0 0 1 8 0v4" />
            </svg>
          </span>
        ) : (
          done && (
            <span className="course-navigator-done" aria-label="✓">
              ✓
            </span>
          )
        )}
      </Link>
    </li>
  );
}

/**
 * The course content list, shared by the lesson-page navigator and the
 * course page. On the course page it is the same list Ahmed asked for:
 * visible BEFORE enrollment (locked rows link to the enroll card), and
 * direct lesson links once enrolled — so picking a lesson opens it
 * instead of leaving the visitor stuck on the course page.
 */
export function CourseContentList({
  courseSlug,
  nav,
  ar,
  locked = false,
  showProgress = true,
  onNavigate
}: {
  courseSlug: string;
  nav: CourseNav;
  ar: boolean;
  locked?: boolean;
  showProgress?: boolean;
  onNavigate?: () => void;
}) {
  // Batch 18: clicking a locked row used to scroll silently to #enroll,
  // which read as "the lesson does not open". Say why, briefly, while
  // the link still takes the visitor to the enroll card.
  const [showLockedNotice, setShowLockedNotice] = useState(false);
  // Batch 24: video ✓ per lesson (device-persisted, live via event).
  const [videoDoneIds, setVideoDoneIds] = useState<ReadonlySet<string>>(new Set());
  // Batch 26: checklist counts tick locally (broadcast from the lesson
  // checklist) — no router.refresh() per tick. Overrides clear when
  // the server nav prop changes (boundary refresh / navigation).
  // Overrides are tagged with the nav object they were based on:
  // when the server prop is replaced (boundary refresh / navigation)
  // the tag stops matching and server counts show again.
  const [checklistOverrideState, setChecklistOverrideState] = useState<{
    base: CourseNav;
    map: ReadonlyMap<string, number>;
  }>({ base: nav, map: new Map() });
  const checklistOverrides = useMemo(
    () => (checklistOverrideState.base === nav ? checklistOverrideState.map : new Map<string, number>()),
    [checklistOverrideState, nav]
  );
  useEffect(() => onChecklistProgress((detail) => {
    setChecklistOverrideState((current) => ({
      base: nav,
      map: new Map(current.base === nav ? current.map : []).set(detail.lessonId, detail.done)
    }));
  }), [nav]);
  const lessonIdsKey = useMemo(
    () => nav.sections.flatMap((section) => section.lessons.map((lesson) => lesson.id)).join(","),
    [nav]
  );
  useEffect(() => {
    const read = () => {
      const ids = new Set<string>();
      try {
        for (const lessonId of lessonIdsKey.split(",")) {
          if (lessonId && window.localStorage.getItem(lessonVideoDoneKey(lessonId))) ids.add(lessonId);
        }
      } catch { /* storage blocked */ }
      setVideoDoneIds(ids);
    };
    read();
    window.addEventListener(VIDEO_DONE_EVENT, read);
    window.addEventListener("storage", read);
    return () => { window.removeEventListener(VIDEO_DONE_EVENT, read); window.removeEventListener("storage", read); };
  }, [lessonIdsKey]);
  useEffect(() => {
    if (!showLockedNotice) return;
    const timer = setTimeout(() => setShowLockedNotice(false), 6000);
    return () => clearTimeout(timer);
  }, [showLockedNotice]);
  // Course % including not-yet-refreshed ticks (same fraction rule as
  // buildCourseNav: completed lesson = 1, else ticked checklist share).
  const shownProgressPercent = useMemo(() => {
    if (checklistOverrides.size === 0 || nav.totalLessons === 0) return nav.progressPercent;
    let sum = 0;
    for (const section of nav.sections) for (const lesson of section.lessons) {
      if (lesson.state === "completed") sum += 1;
      else if (lesson.checklistTotal > 0) {
        sum += Math.min(checklistOverrides.get(lesson.id) ?? lesson.checklistDone, lesson.checklistTotal) / lesson.checklistTotal;
      }
    }
    return Math.round((sum / nav.totalLessons) * 100);
  }, [nav, checklistOverrides]);
  const handleNavigate = () => {
    if (locked) setShowLockedNotice(true);
    onNavigate?.();
  };
  return (
    <div className="course-navigator-list">
      {showProgress && !locked && (
        <div className="course-navigator-progress">
          <div className="course-navigator-progress-row">
            <strong>
              {ar ? "تقدّمك في الدورة" : "Your progress"}: {shownProgressPercent}
              {ar ? "٪" : "%"}
            </strong>
            <span>
              {nav.completedTotal} / {nav.totalLessons} {ar ? "درس" : "lessons"}
            </span>
          </div>
          <div
            className="course-navigator-progress-bar"
            role="progressbar"
            aria-valuenow={shownProgressPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={ar ? "تقدّمك في الدورة" : "Your progress"}
          >
            <span style={{ width: `${shownProgressPercent}%` }} />
          </div>
        </div>
      )}
      {locked && showLockedNotice && (
        <p className="course-navigator-locked-notice" role="status">
          {ar
            ? "سجّل في الدورة الأول لفتح الدرس والامتحان"
            : "Enroll in the course first to open lessons and exams"}
          <button
            type="button"
            className="course-navigator-locked-notice-close"
            onClick={() => setShowLockedNotice(false)}
            aria-label={ar ? "إغلاق" : "Close"}
          >
            ×
          </button>
        </p>
      )}
      {nav.sections.map((section, sectionIndex) => {
        const isCurrentSection = section.lessons.some((lesson) => lesson.state === "current");
        return (
          <details key={section.id} className="course-navigator-section" open={isCurrentSection || (locked && sectionIndex === 0)}>
            <summary>
              <BilingualText en={section.title_en} ar={section.title_ar} />
              <span className="course-navigator-count">
                {section.completedCount}/{section.lessons.length}
              </span>
            </summary>
            <ul>
              {section.lessons.map((lesson: CourseNavLesson) => {
                const lessonHref = `/courses/${courseSlug}/lessons/${lesson.slug}`;
                const shownChecklistDone = Math.min(
                  checklistOverrides.get(lesson.id) ?? lesson.checklistDone,
                  lesson.checklistTotal
                );
                const shownChecklistState =
                  lesson.checklistTotal === 0 ? "none" : shownChecklistDone >= lesson.checklistTotal ? "completed" : "todo";
                return (
                  <Fragment key={lesson.id}>
                    <NavRow
                      href={lessonHref}
                      kind="video"
                      title={<BilingualText en={lesson.title_en} ar={lesson.title_ar} />}
                      meta={lesson.duration_minutes !== null ? `${lesson.duration_minutes} ${ar ? "د" : "min"}` : undefined}
                      done={lesson.state === "completed" || videoDoneIds.has(lesson.id)}
                      current={lesson.state === "current"}
                      locked={locked}
                      onNavigate={handleNavigate}
                    />
                    {lesson.checklistState !== "none" && (
                      <NavRow
                        href={`${lessonHref}#checklist`}
                        kind="checklist"
                        title={ar ? "قائمة التحقق" : "Checklist"}
                        meta={`${shownChecklistDone}/${lesson.checklistTotal}`}
                        done={shownChecklistState === "completed"}
                        locked={locked}
                        onNavigate={handleNavigate}
                      />
                    )}
                    {lesson.examState !== "none" && (
                      <NavRow
                        href={`${lessonHref}#exam`}
                        kind="exam"
                        title={<BilingualText en={lesson.examTitleEn || "Lesson test"} ar={lesson.examTitleAr || "اختبار الدرس"} />}
                        meta={
                          !locked && lesson.examState !== "passed" && shownChecklistState === "todo"
                            ? ar
                              ? `أكمل القائمة ${shownChecklistDone}/${lesson.checklistTotal}`
                              : `Finish checklist ${shownChecklistDone}/${lesson.checklistTotal}`
                            : undefined
                        }
                        done={lesson.examState === "passed"}
                        locked={locked}
                        examLocked={!locked && lesson.examState !== "passed" && shownChecklistState === "todo"}
                        onNavigate={handleNavigate}
                      />
                    )}
                  </Fragment>
                );
              })}
            </ul>
          </details>
        );
      })}
    </div>
  );
}

function CourseNavigatorList({
  courseSlug,
  nav,
  ar,
  onNavigate
}: {
  courseSlug: string;
  nav: CourseNav;
  ar: boolean;
  onNavigate?: () => void;
}) {
  return <CourseContentList courseSlug={courseSlug} nav={nav} ar={ar} onNavigate={onNavigate} />;
}
