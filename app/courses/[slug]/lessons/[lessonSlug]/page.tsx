import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { sanitizeLessonHtml } from "@/lib/sanitize";
import { createClient } from "@/lib/supabase/server";
import { parseVideoUrl } from "@/lib/video";
import { parseChecklist, isChecklistComplete } from "@/lib/checklist";
import { deriveExamResult, loadEssayQuestionIds } from "@/lib/exam-result";
import { buildCourseNav } from "@/lib/course-nav";
import { CourseNavigator } from "@/components/course-navigator";
import { BilingualText } from "@/components/bilingual-text";
import { LessonChecklist, MarkCompleteButton } from "@/components/lesson-interactions";
import { LessonVideo, LessonVideoEmbed } from "@/components/lesson-video";
import { ResourceGallery, type GalleryResource } from "@/components/resource-gallery";
import { LessonStatusChips } from "@/components/lesson-status-chips";

export const dynamic = "force-dynamic";

/**
 * Batch 18: real lesson title in the browser tab (was the generic,
 * duplicated «درس الدورة | Nurse Academy | Nurse Academy»). Lesson and
 * course titles are already public on the course page; the page itself
 * stays noindex/nofollow and enrollment-gated. Any lookup failure
 * falls back to the generic title — metadata must never break the page.
 */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const fallback: Metadata = { title: "درس الدورة | Nurse Academy", robots: { index: false, follow: false } };
  try {
    const { slug, lessonSlug } = await params;
    const supabase = await createClient();
    const { data: course, error: courseError } = await supabase
      .from("courses")
      .select("id,title_ar,title_en")
      .eq("slug", slug)
      .eq("status", "published")
      .maybeSingle();
    // Soft-404 fix (audit 2026-12-24): unknown course/lesson slugs must
    // answer a real 404. The page's notFound() runs after the sibling
    // loading.tsx has streamed a 200 shell; metadata resolves first, so
    // notFound() here sets the status. A read ERROR still falls back —
    // a transient DB failure is not a missing lesson.
    if (!course) {
      if (!courseError) notFound();
      return fallback;
    }
    const { data: sectionRows, error: sectionError } = await supabase
      .from("course_sections")
      .select("id")
      .eq("course_id", course.id)
      .limit(500);
    const sectionIds = (sectionRows ?? []).map((section) => section.id);
    if (!sectionIds.length) {
      if (!sectionError) notFound();
      return fallback;
    }
    const { data: lesson, error: lessonError } = await supabase
      .from("course_lessons")
      .select("title_ar,title_en")
      .in("section_id", sectionIds)
      .eq("slug", lessonSlug)
      .eq("status", "published")
      .limit(1)
      .maybeSingle();
    if (!lesson) {
      if (!lessonError) notFound();
      return fallback;
    }
    const lessonTitle = lesson.title_en || lesson.title_ar;
    const courseTitle = course.title_en || course.title_ar;
    if (!lessonTitle) return fallback;
    return {
      title: courseTitle ? `${lessonTitle} | ${courseTitle} | Nurse Academy` : `${lessonTitle} | Nurse Academy`,
      robots: { index: false, follow: false }
    };
  } catch (error) {
    // notFound() above throws — let it through so the 404 status stands.
    if (error && typeof error === "object" && "digest" in error && String((error as { digest: unknown }).digest).startsWith("NEXT_NOT_FOUND")) throw error;
    return fallback;
  }
}

type Props = { params: Promise<{ slug: string; lessonSlug: string }> };
type CourseSection = { id: string; position: number; title_ar: string; title_en: string };
type CourseLesson = { id: string; section_id: string; slug: string; position: number; title_ar: string; title_en: string; summary_ar: string; summary_en: string; content_ar: string; content_en: string; duration_minutes: number | null; video_url: string | null; video_allow_external: boolean; checklist: unknown };
type CourseResource = { id: string; title_ar: string; title_en: string; resource_type: string; external_url: string | null; storage_path: string | null };
type LessonExam = { id: string; title_ar: string; title_en: string; duration_minutes: number | null; pass_percent: number; max_attempts: number };
type ExamAttempt = { id: string; status: string; score_percent: number | null; attempt_number: number; submitted_at: string | null; graded_at: string | null; answers: Record<string, { manual_score?: unknown }> | null };

export default async function EnrolledLessonPage({ params }: Props) {
  const { slug, lessonSlug } = await params;
  const supabase = await createClient();
  // Step 1 (parallel): the session check and the course lookup do not
  // depend on each other — running them together saves a round-trip on
  // every lesson load.
  const [user, { data: course }] = await Promise.all([
    requireUser(),
    supabase.from("courses").select("id,title_ar,title_en,slug").eq("slug", slug).eq("status", "published").maybeSingle()
  ]);
  if (!user.roles.includes("student")) redirect("/dashboard");
  if (!course) notFound();

  // Step 2 (parallel): enrollment and sections both need only the course.
  const [{ data: enrollment }, { data: sectionRows }] = await Promise.all([
    supabase.from("course_enrollments").select("id").eq("course_id", course.id).eq("student_id", user.id).in("status", ["active", "completed"]).limit(1).maybeSingle(),
    supabase.from("course_sections").select("id,position,title_ar,title_en").eq("course_id", course.id).order("position", { ascending: true }).limit(500)
  ]);
  if (!enrollment) redirect("/dashboard?access=course-required");
  const sections = (sectionRows ?? []) as CourseSection[];
  if (!sections.length) notFound();
  const sectionIds = sections.map((section) => section.id);

  // Step 3: the published lessons of this course, in order.
  const { data: lessonRows } = await supabase
    .from("course_lessons")
    .select("id,section_id,slug,position,title_ar,title_en,summary_ar,summary_en,content_ar,content_en,duration_minutes,video_url,video_allow_external,checklist")
    .in("section_id", sectionIds)
    .eq("status", "published")
    .order("position", { ascending: true })
    .limit(1000);
  const lessons = (lessonRows ?? []) as CourseLesson[];
  const lesson = lessons.find((item) => item.slug === lessonSlug);
  if (!lesson) notFound();

  // Step 4 (parallel): this lesson's progress, resources, exam, checklist
  // ticks — plus the per-lesson data the navigator needs: every lesson's
  // completion state, every checklist's ticked count, and this course's
  // published exams (so the navigator can show the Moodle-style rows:
  // video / checklist / exam, each with its own ✓).
  const lessonIds = lessons.map((item) => item.id);
  const [{ data: ownProgress }, { data: resourceRows }, { data: examRows }, { data: doneRows }, { data: allProgressRows }, { data: allChecklistRows }, { data: courseExamRows }] = await Promise.all([
    supabase.from("learning_progress").select("id,progress_percent,completed_at,updated_at").eq("student_id", user.id).eq("lesson_id", lesson.id).order("updated_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("lesson_resources").select("id,title_ar,title_en,resource_type,external_url,storage_path").eq("lesson_id", lesson.id).order("position", { ascending: true }).limit(100),
    supabase.from("exams").select("id,title_ar,title_en,duration_minutes,pass_percent,max_attempts").eq("course_id", course.id).eq("lesson_id", lesson.id).eq("status", "published").order("created_at", { ascending: true }).limit(5),
    supabase.from("lesson_checklist_progress").select("item_id").eq("student_id", user.id).eq("lesson_id", lesson.id).eq("done", true).limit(500),
    supabase.from("learning_progress").select("lesson_id,progress_percent,completed_at").eq("student_id", user.id).in("lesson_id", lessonIds).limit(1000),
    supabase.from("lesson_checklist_progress").select("lesson_id,item_id").eq("student_id", user.id).in("lesson_id", lessonIds).eq("done", true).limit(1000),
    supabase.from("exams").select("id,lesson_id,title_ar,title_en,pass_percent").eq("course_id", course.id).eq("status", "published").in("lesson_id", lessonIds).limit(100)
  ]);
  const completed = Boolean(ownProgress?.completed_at || Number(ownProgress?.progress_percent ?? 0) >= 100);
  const completedLessonIds = new Set(
    (allProgressRows ?? [])
      .filter((row) => (row as { completed_at: string | null; progress_percent: number | null }).completed_at || Number((row as { progress_percent: number | null }).progress_percent ?? 0) >= 100)
      .map((row) => (row as { lesson_id: string }).lesson_id)
  );
  const checklistDoneCounts = new Map<string, number>();
  for (const row of (allChecklistRows ?? []) as { lesson_id: string; item_id: string }[]) {
    checklistDoneCounts.set(row.lesson_id, (checklistDoneCounts.get(row.lesson_id) ?? 0) + 1);
  }
  const checklistExtras = new Map(
    lessons.map((item) => [item.id, { total: parseChecklist(item.checklist).length, done: checklistDoneCounts.get(item.id) ?? 0 }])
  );
  // Passed = a finally-graded attempt meeting the pass mark. H6: an
  // attempt with essays awaiting manual grading is pending, so its auto
  // score never marks the navigator exam row passed.
  const courseExamList = (courseExamRows ?? []) as { id: string; lesson_id: string; title_ar: string; title_en: string; pass_percent: number }[];
  let examAttempts: { exam_id: string; score_percent: number | null; status: string; answers: Record<string, { manual_score?: unknown }> | null }[] = [];
  let essayIdsByExam = new Map<string, string[]>();
  if (courseExamList.length > 0) {
    const [{ data: attemptRows }, essayIds] = await Promise.all([
      supabase
        .from("exam_attempts")
        .select("exam_id,score_percent,status,answers")
        .eq("student_id", user.id)
        .in("exam_id", courseExamList.map((exam) => exam.id))
        .limit(500),
      loadEssayQuestionIds(supabase, courseExamList.map((exam) => exam.id))
    ]);
    examAttempts = (attemptRows ?? []) as typeof examAttempts;
    essayIdsByExam = essayIds;
  }
  const examExtras = new Map(
    courseExamList.map((exam) => {
      const passed = examAttempts.some(
        (attempt) =>
          attempt.exam_id === exam.id &&
          deriveExamResult({
            status: attempt.status,
            scorePercent: attempt.score_percent,
            passPercent: exam.pass_percent,
            essayQuestionIds: essayIdsByExam.get(exam.id) ?? [],
            answers: attempt.answers
          }).passed
      );
      return [exam.lesson_id, { title_ar: exam.title_ar, title_en: exam.title_en, passed }];
    })
  );
  const nav = buildCourseNav(sections, lessons, completedLessonIds, lessonSlug, { checklist: checklistExtras, exams: examExtras });
  const ar = user.preferredLanguage !== "en";
  const section = sections.find((item) => item.id === lesson.section_id);

  // Batch 15: lesson content reads English-first with the Arabic
  // translation smaller underneath (Ahmed 2026-12-11). Content is
  // sanitized on save (create + update); sanitize again at render so
  // rows stored before sanitization can never reach the learner raw.
  // Plain-text rows (no HTML tags) keep the paragraph rendering.
  const sanitizedContentEn = lesson.content_en ? sanitizeLessonHtml(lesson.content_en) : "";
  const sanitizedContentAr = lesson.content_ar ? sanitizeLessonHtml(lesson.content_ar) : "";

  // Video: always plays on-site. The source link appears only when the
  // creator allowed it (video_allow_external); otherwise there is no
  // outbound link at all.
  const video = parseVideoUrl(typeof lesson.video_url === "string" ? lesson.video_url : "");
  const videoPlayable = video.kind !== "invalid" && video.embedUrl !== null;

  // Checklist → test → result. The test unlocks only when every item is
  // ticked; the result comes from the latest attempt of the attached exam.
  const checklist = parseChecklist(lesson.checklist);
  const doneIds = new Set((doneRows ?? []).map((row) => row.item_id as string));
  const checklistDone = isChecklistComplete(checklist, doneIds);
  const lessonExams = (examRows ?? []) as LessonExam[];
  const lessonExam = lessonExams[0] ?? null;
  let latestAttempt: ExamAttempt | null = null;
  if (lessonExam) {
    const { data: attemptRows } = await supabase
      .from("exam_attempts")
      .select("id,status,score_percent,attempt_number,submitted_at,graded_at,answers")
      .eq("exam_id", lessonExam.id)
      .eq("student_id", user.id)
      .order("attempt_number", { ascending: false })
      .limit(1);
    latestAttempt = (attemptRows ?? [])[0] as ExamAttempt | undefined ?? null;
  }
  // H6: ungraded essays ⇒ pending-grading, never the auto score as a
  // pass/fail (deriveExamResult; essay ids already loaded for the nav).
  const derivedResult = latestAttempt
    ? deriveExamResult({
        status: latestAttempt.status,
        scorePercent: latestAttempt.score_percent,
        passPercent: lessonExam?.pass_percent,
        essayQuestionIds: lessonExam ? essayIdsByExam.get(lessonExam.id) ?? [] : [],
        answers: latestAttempt.answers
      })
    : null;
  const attemptResult = derivedResult && derivedResult.state !== "in_progress"
    ? { score: derivedResult.score, passed: derivedResult.passed, pending: derivedResult.pending }
    : null;

  const resources = (resourceRows ?? []) as CourseResource[];
  const safeResources = resources.map((resource) => {
    let href: string | null = null;
    if (resource.storage_path) {
      href = `/api/resources/${resource.id}`;
    } else if (resource.external_url) {
      try {
        const parsed = new URL(resource.external_url);
        if (parsed.protocol === "https:" || parsed.protocol === "http:") href = parsed.href;
      } catch { href = null; }
    }
    // Batch 16: checklist pages (images) and PDFs open in a floating
    // window over the lesson instead of an external page.
    const pathForKind = (resource.storage_path ?? resource.external_url ?? "").toLowerCase();
    const kind: GalleryResource["kind"] = /\.(png|jpe?g|webp|gif)(\?|$)/.test(pathForKind)
      ? "image"
      : /\.pdf(\?|$)/.test(pathForKind)
        ? "pdf"
        : "link";
    return { ...resource, href, kind };
  });
  const videoResources = safeResources.filter((resource) => resource.resource_type === "video" && resource.href);
  const galleryResources: GalleryResource[] = safeResources
    .filter((resource) => !(resource.resource_type === "video" && resource.href))
    .map((resource) => ({ id: resource.id, title_ar: resource.title_ar, title_en: resource.title_en, href: resource.href, kind: resource.kind }));

  return <div className="student-lesson-page" dir={ar ? "rtl" : "ltr"}>
    <div className="student-lesson-layout">
      <CourseNavigator courseSlug={slug} nav={nav} ar={ar} />
      <div className="student-lesson-shell">
        <div className="student-lesson-breadcrumbs"><Link href="/dashboard">{ar ? "لوحة الطالب" : "Student dashboard"}</Link><span>›</span><Link href={`/courses/${course.slug}`}><BilingualText en={course.title_en} ar={course.title_ar} layout="inline" /></Link><span>›</span><span><BilingualText en={lesson.title_en} ar={lesson.title_ar} layout="inline" /></span></div>
        <header className="student-lesson-heading"><span className="student-overline">{section ? <BilingualText en={section.title_en} ar={section.title_ar} layout="inline" /> : ""}</span><h1><BilingualText en={lesson.title_en} ar={lesson.title_ar} /></h1>{(lesson.summary_en || lesson.summary_ar) && <p><BilingualText en={lesson.summary_en} ar={lesson.summary_ar} /></p>}<div className="student-lesson-meta">{lesson.duration_minutes !== null && <span><IconClock />{lesson.duration_minutes} {ar ? "دقيقة" : "min"}</span>}<span>{nav.currentIndex + 1} / {lessons.length} {ar ? "درس" : "lessons"}</span></div></header>
        <LessonStatusChips lessonId={lesson.id} hasVideo={videoPlayable || videoResources.length > 0} checklistDone={doneIds.size} checklistTotal={checklist.length} examState={!lessonExam ? "none" : attemptResult?.passed ? "passed" : !checklistDone ? "locked" : "open"} ar={ar} />
        {videoPlayable && <section className="student-lesson-video"><h2>{ar ? "فيديو الدرس" : "Lesson video"}</h2><div className="lesson-video-player">{video.kind === "direct" ? <LessonVideo src={video.embedUrl!} storageKey={`lesson:${lesson.id}`} ar={ar} /> : <LessonVideoEmbed src={video.embedUrl!} title={lesson.title_en || lesson.title_ar} ar={ar} />}</div>{lesson.video_allow_external && video.watchUrl && <p><a href={video.watchUrl} target="_blank" rel="noreferrer">{ar ? "فتح الفيديو في مصدره ↗" : "Open the video at its source ↗"}</a></p>}</section>}
        <article className="student-lesson-content">{sanitizedContentEn || sanitizedContentAr ? <><div dir={sanitizedContentEn ? "ltr" : "rtl"} lang={sanitizedContentEn ? "en" : "ar"}><LessonContentBlock sanitized={sanitizedContentEn || sanitizedContentAr} /></div>{sanitizedContentEn && sanitizedContentAr && <div className="lesson-content-arabic" dir="rtl" lang="ar"><LessonContentBlock sanitized={sanitizedContentAr} /></div>}</> : <p className="student-lesson-no-content">{ar ? "لم يضف ناشر الدورة محتوى نصيًا لهذا الدرس بعد." : "The course publisher has not added lesson text yet."}</p>}</article>
        {safeResources.length > 0 && <section className="student-lesson-resources"><h2>{ar ? "موارد الدرس" : "Lesson resources"}</h2>{videoResources.length > 0 && <ul>{videoResources.map((resource) => <li key={resource.id}><LessonVideo src={resource.href!} storageKey={`resource:${resource.id}`} ar={ar} /><BilingualText en={resource.title_en} ar={resource.title_ar} layout="inline" /></li>)}</ul>}{galleryResources.length > 0 && <ResourceGallery items={galleryResources} ar={ar} />}</section>}
        {checklist.length > 0 && <section className="student-lesson-checklist" id="checklist"><h2>{ar ? "قائمة التحقق" : "Checklist"}</h2><LessonChecklist courseSlug={slug} lessonId={lesson.id} lessonSlug={lesson.slug} items={checklist.map((item) => ({ id: item.id, text_ar: item.text_ar, text_en: item.text_en }))} initialDoneIds={[...doneIds]} ar={ar} /></section>}
        {lessonExam && <section className="student-lesson-exam" id="exam"><h2>{ar ? "اختبار الدرس" : "Lesson test"}</h2><p><strong><BilingualText en={lessonExam.title_en} ar={lessonExam.title_ar} /></strong></p><p>{ar ? `درجة النجاح: ${lessonExam.pass_percent}٪ من الدرجة` : `Pass mark: ${lessonExam.pass_percent}% of the score`}{lessonExam.duration_minutes ? (ar ? ` · المدة: ${lessonExam.duration_minutes} دقيقة` : ` · ${lessonExam.duration_minutes} minutes`) : ""}{ar ? ` · المحاولات: ${lessonExam.max_attempts}` : ` · Attempts: ${lessonExam.max_attempts}`}</p>{attemptResult ? <div className="student-exam-result"><p>{attemptResult.pending ? (ar ? "تم تسليم محاولتك — النتيجة بعد التصحيح اليدوي." : "Your attempt was submitted — the result comes after manual grading.") : attemptResult.passed ? (ar ? `أحسنت! نتيجتك ${attemptResult.score}% — ناجح.` : `Well done! You scored ${attemptResult.score}% — passed.`) : (ar ? `نتيجتك ${attemptResult.score}% — لم تحقق درجة النجاح هذه المرة.` : `You scored ${attemptResult.score}% — below the passing grade this time.`)}</p><Link href={`/courses/${slug}/exams/${lessonExam.id}`} className="student-outline-button">{ar ? "عرض تفاصيل النتيجة" : "View result details"}</Link></div> : !checklistDone ? <p className="student-exam-locked">{ar ? "أكمل قائمة التحقق أولًا لفتح الاختبار." : "Complete the checklist first to unlock the test."}</p> : <Link href={`/courses/${slug}/exams/${lessonExam.id}`} className="student-primary-button">{ar ? "ابدأ الاختبار" : "Start the test"}</Link>}</section>}
        <footer className="student-lesson-footer"><div className="student-lesson-pager">{nav.previousSlug ? <Link prefetch href={`/courses/${slug}/lessons/${nav.previousSlug}`} className="student-outline-button">{ar ? "الدرس السابق" : "Previous lesson"}</Link> : <span />}{nav.nextSlug && <Link prefetch href={`/courses/${slug}/lessons/${nav.nextSlug}`} className="student-outline-button">{ar ? "الدرس التالي" : "Next lesson"}</Link>}</div><div className="student-lesson-completion">{completed ? <span className="student-lesson-completed"><IconCheck />{ar ? "أكملت هذا الدرس" : "Lesson completed"}</span> : checklist.length > 0 && !checklistDone ? <span className="student-lesson-locked-note">{ar ? "أكمل قائمة التحقق لإتمام الدرس." : "Complete the checklist to finish the lesson."}</span> : <MarkCompleteButton courseSlug={slug} lessonId={lesson.id} lessonSlug={lesson.slug} ar={ar} />}</div></footer>
        <Link href="/dashboard" className="student-lesson-back">{ar ? "العودة إلى دوراتي" : "Back to my courses"}</Link>
      </div>
    </div>
  </div>;
}

function LessonContentBlock({ sanitized }: { sanitized: string }) {
  if (/<[a-z][\s\S]*>/i.test(sanitized)) {
    return <div dangerouslySetInnerHTML={{ __html: sanitized }} />;
  }
  return <>{sanitized.split(/\n{2,}/).map((paragraph, i) => <p key={i}>{paragraph}</p>)}</>;
}

function IconClock() { return <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>; }
function IconCheck() { return <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 4 4L19 6" /></svg>; }
