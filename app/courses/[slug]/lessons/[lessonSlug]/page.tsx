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
import { getPublicCourseStructure } from "@/lib/course-structure";
import { CourseNavigator } from "@/components/course-navigator";
import { BilingualText } from "@/components/bilingual-text";
import { LessonChecklist, MarkCompleteButton } from "@/components/lesson-interactions";
import { LessonVideo, LessonVideoEmbed } from "@/components/lesson-video";
import { ResourceGallery, type GalleryResource } from "@/components/resource-gallery";
import { ProtectedContent } from "@/components/content-guard";
import { LessonStatusChips } from "@/components/lesson-status-chips";

export const dynamic = "force-dynamic";

/**
 * Batch 18: real lesson title in the browser tab. Batch 25: titles come
 * from the cached public course structure — metadata previously ran 3
 * sequential queries (course → sections → lesson) that the page then
 * repeated. Unknown course/lesson still answers a real 404 here,
 * before the loading.tsx shell streams.
 */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const fallback: Metadata = { title: "درس الدورة | Nurse Academy", robots: { index: false, follow: false } };
  const { slug, lessonSlug } = await params;
  const structure = await getPublicCourseStructure(slug);
  if (!structure) notFound();
  const lesson = structure.lessons.find((item) => item.slug === lessonSlug);
  if (!lesson) notFound();
  const lessonTitle = lesson.title_en || lesson.title_ar;
  const courseTitle = structure.course.title_en || structure.course.title_ar;
  if (!lessonTitle) return fallback;
  return {
    title: courseTitle ? `${lessonTitle} | ${courseTitle} | Nurse Academy` : `${lessonTitle} | Nurse Academy`,
    robots: { index: false, follow: false }
  };
}

type Props = { params: Promise<{ slug: string; lessonSlug: string }> };
type CourseResource = { id: string; title_ar: string; title_en: string; resource_type: string; external_url: string | null; storage_path: string | null };

export default async function EnrolledLessonPage({ params }: Props) {
  const { slug, lessonSlug } = await params;
  const supabase = await createClient();
  // Batch 25: session + cached public structure in parallel. Before,
  // this page ran ~17 queries in 6 waves, including every lesson's
  // full content + checklist, and duplicated own-progress / checklist
  // ticks / exam / latest-attempt reads that the navigator data
  // already contained.
  const [user, structure] = await Promise.all([requireUser(), getPublicCourseStructure(slug)]);
  if (!user.roles.includes("student")) redirect("/dashboard");
  if (!structure) notFound();
  const course = structure.course;
  const sections = structure.sections;
  const lessons = structure.lessons;
  const lessonMeta = lessons.find((item) => item.slug === lessonSlug);
  if (!lessonMeta) notFound();
  const lessonIds = lessons.map((item) => item.id);
  const courseExams = structure.exams.filter((exam) => exam.lesson_id);

  // One parallel wave: enrollment gate, THIS lesson's full row (only
  // one lesson's content/checklist, not all), its resources, and the
  // student's progress/ticks/attempts for the navigator ✓ states.
  // Nothing renders before the enrollment check below, and RLS scopes
  // every user-state read to this student.
  const [{ data: enrollment }, { data: lessonRow }, { data: resourceRows }, { data: allProgressRows }, { data: allChecklistRows }, { data: attemptRows }, essayIdsByExam] = await Promise.all([
    supabase.from("course_enrollments").select("id").eq("course_id", course.id).eq("student_id", user.id).in("status", ["active", "completed"]).limit(1).maybeSingle(),
    supabase.from("course_lessons").select("summary_ar,summary_en,content_ar,content_en,video_url,video_allow_external,checklist").eq("id", lessonMeta.id).eq("status", "published").maybeSingle(),
    supabase.from("lesson_resources").select("id,title_ar,title_en,resource_type,external_url,storage_path").eq("lesson_id", lessonMeta.id).order("position", { ascending: true }).limit(100),
    supabase.from("learning_progress").select("lesson_id,progress_percent,completed_at").eq("student_id", user.id).in("lesson_id", lessonIds).limit(1000),
    supabase.from("lesson_checklist_progress").select("lesson_id,item_id").eq("student_id", user.id).in("lesson_id", lessonIds).eq("done", true).limit(1000),
    courseExams.length
      ? // Batch 26: no `answers` here — that jsonb (every answer of
        // every attempt) was the heaviest column on the page and is
        // only read to spot ungraded essays. It is fetched below,
        // only for exams that actually have essay questions.
        supabase.from("exam_attempts").select("id,exam_id,status,score_percent,attempt_number,submitted_at,graded_at").eq("student_id", user.id).in("exam_id", courseExams.map((exam) => exam.id)).limit(500)
      : Promise.resolve({ data: [] as never[] }),
    courseExams.length ? loadEssayQuestionIds(supabase, courseExams.map((exam) => exam.id)) : Promise.resolve(new Map<string, string[]>())
  ]);
  if (!enrollment) redirect("/dashboard?access=course-required");
  if (!lessonRow) notFound();
  // Essay answers, only when an essay exam exists (see above). MCQ
  // courses — the common case — keep the exact same wave count with a
  // far lighter attempts payload; essay courses pay one extra wave
  // for answers of essay-exam attempts only.
  const essayExamIds = [...essayIdsByExam.keys()].filter((examId) => (essayIdsByExam.get(examId)?.length ?? 0) > 0);
  const answersByAttemptId = new Map<string, Record<string, { manual_score?: unknown }> | null>();
  if (essayExamIds.length > 0) {
    const { data: answerRows } = await supabase
      .from("exam_attempts")
      .select("id,answers")
      .eq("student_id", user.id)
      .in("exam_id", essayExamIds)
      .limit(500);
    for (const row of (answerRows ?? []) as { id: string; answers: Record<string, { manual_score?: unknown }> | null }[]) {
      answersByAttemptId.set(row.id, row.answers);
    }
  }
  const lesson = { ...lessonMeta, ...(lessonRow as { summary_ar: string; summary_en: string; content_ar: string; content_en: string; video_url: string | null; video_allow_external: boolean; checklist: unknown }) };

  const progressRows = (allProgressRows ?? []) as { lesson_id: string; progress_percent: number | null; completed_at: string | null }[];
  const completedLessonIds = new Set(
    progressRows
      .filter((row) => row.completed_at || Number(row.progress_percent ?? 0) >= 100)
      .map((row) => row.lesson_id)
  );
  const completed = completedLessonIds.has(lesson.id);
  const checklistRows = (allChecklistRows ?? []) as { lesson_id: string; item_id: string }[];
  const checklistDoneCounts = new Map<string, number>();
  for (const row of checklistRows) {
    checklistDoneCounts.set(row.lesson_id, (checklistDoneCounts.get(row.lesson_id) ?? 0) + 1);
  }
  const checklistExtras = new Map(
    lessons.map((item) => [item.id, { total: item.checklistTotal, done: Math.min(checklistDoneCounts.get(item.id) ?? 0, item.checklistTotal) }])
  );
  const attempts = ((attemptRows ?? []) as { id: string; exam_id: string; status: string; score_percent: number | null; attempt_number: number; submitted_at: string | null; graded_at: string | null }[]).map(
    (attempt) => ({ ...attempt, answers: answersByAttemptId.get(attempt.id) ?? null })
  );
  // H6: pending-grading attempts never mark the exam row passed.
  const examExtras = new Map(
    courseExams.map((exam) => {
      const passed = attempts.some(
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
      return [exam.lesson_id as string, { title_ar: exam.title_ar, title_en: exam.title_en, passed }];
    })
  );
  const nav = buildCourseNav(sections, lessons, completedLessonIds, lessonSlug, { checklist: checklistExtras, exams: examExtras });
  const ar = user.preferredLanguage !== "en";
  const section = sections.find((item) => item.id === lesson.section_id);
  const sanitizedContentEn = lesson.content_en ? sanitizeLessonHtml(lesson.content_en) : "";
  const sanitizedContentAr = lesson.content_ar ? sanitizeLessonHtml(lesson.content_ar) : "";
  const video = parseVideoUrl(typeof lesson.video_url === "string" ? lesson.video_url : "");
  const videoPlayable = video.kind !== "invalid" && video.embedUrl !== null;
  const checklist = parseChecklist(lesson.checklist);
  const doneIds = new Set(checklistRows.filter((row) => row.lesson_id === lesson.id).map((row) => row.item_id));
  const checklistDone = isChecklistComplete(checklist, doneIds);
  const lessonExam = courseExams.find((exam) => exam.lesson_id === lesson.id) ?? null;
  const latestAttempt = lessonExam
    ? attempts.filter((attempt) => attempt.exam_id === lessonExam.id).sort((a, b) => b.attempt_number - a.attempt_number)[0] ?? null
    : null;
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
  const posterHref = safeResources.find((resource) => resource.kind === "image" && resource.href)?.href ?? undefined;
  const galleryResources: GalleryResource[] = safeResources
    .filter((resource) => !(resource.resource_type === "video" && resource.href))
    .map((resource) => ({ id: resource.id, title_ar: resource.title_ar, title_en: resource.title_en, href: resource.href, kind: resource.kind }));

  return <div className="student-lesson-page" dir={ar ? "rtl" : "ltr"}><link rel="preconnect" href="https://s3.eu-central-003.backblazeb2.com" crossOrigin="anonymous" />
    <div className="student-lesson-layout">
      <CourseNavigator courseSlug={slug} nav={nav} ar={ar} />
      <div className="student-lesson-shell"><ProtectedContent ar={ar}>
        <div className="student-lesson-breadcrumbs"><Link href="/dashboard">{ar ? "لوحة الطالب" : "Student dashboard"}</Link><span>›</span><Link href={`/courses/${course.slug}`}><BilingualText en={course.title_en} ar={course.title_ar} layout="inline" /></Link><span>›</span><span><BilingualText en={lesson.title_en} ar={lesson.title_ar} layout="inline" /></span></div>
        <header className="student-lesson-heading"><span className="student-overline">{section ? <BilingualText en={section.title_en} ar={section.title_ar} layout="inline" /> : ""}</span><h1><BilingualText en={lesson.title_en} ar={lesson.title_ar} /></h1>{(lesson.summary_en || lesson.summary_ar) && <p><BilingualText en={lesson.summary_en} ar={lesson.summary_ar} /></p>}<div className="student-lesson-meta">{lesson.duration_minutes !== null && <span><IconClock />{lesson.duration_minutes} {ar ? "دقيقة" : "min"}</span>}<span>{nav.currentIndex + 1} / {lessons.length} {ar ? "درس" : "lessons"}</span></div></header>
        <LessonStatusChips lessonId={lesson.id} hasVideo={videoPlayable || videoResources.length > 0} checklistDone={doneIds.size} checklistTotal={checklist.length} examState={!lessonExam ? "none" : attemptResult?.passed ? "passed" : !checklistDone ? "locked" : "open"} ar={ar} />
        {videoPlayable && <section className="student-lesson-video"><h2>{ar ? "فيديو الدرس" : "Lesson video"}</h2><div className="lesson-video-player">{video.kind === "direct" ? <LessonVideo src={video.embedUrl!} storageKey={`lesson:${lesson.id}`} ar={ar} primary poster={posterHref} /> : <LessonVideoEmbed src={video.embedUrl!} title={lesson.title_en || lesson.title_ar} ar={ar} />}</div>{lesson.video_allow_external && video.watchUrl && <p><a href={video.watchUrl} target="_blank" rel="noreferrer">{ar ? "فتح الفيديو في مصدره ↗" : "Open the video at its source ↗"}</a></p>}</section>}
        <article className="student-lesson-content">{sanitizedContentEn || sanitizedContentAr ? <><div dir={sanitizedContentEn ? "ltr" : "rtl"} lang={sanitizedContentEn ? "en" : "ar"}><LessonContentBlock sanitized={sanitizedContentEn || sanitizedContentAr} /></div>{sanitizedContentEn && sanitizedContentAr && <div className="lesson-content-arabic" dir="rtl" lang="ar"><LessonContentBlock sanitized={sanitizedContentAr} /></div>}</> : <p className="student-lesson-no-content">{ar ? "لم يضف ناشر الدورة محتوى نصيًا لهذا الدرس بعد." : "The course publisher has not added lesson text yet."}</p>}</article>
        {safeResources.length > 0 && <section className="student-lesson-resources"><h2>{ar ? "موارد الدرس" : "Lesson resources"}</h2>{videoResources.length > 0 && <ul>{videoResources.map((resource, index) => <li key={resource.id}><LessonVideo src={resource.href!} storageKey={`resource:${resource.id}`} ar={ar} primary={index === 0 && !videoPlayable} poster={index === 0 && !videoPlayable ? posterHref : undefined} preloadMode={index === 0 && !videoPlayable ? "metadata" : "none"} /><BilingualText en={resource.title_en} ar={resource.title_ar} layout="inline" /></li>)}</ul>}{galleryResources.length > 0 && <ResourceGallery items={galleryResources} ar={ar} />}</section>}
        {checklist.length > 0 && <section className="student-lesson-checklist" id="checklist"><h2>{ar ? "قائمة أداء الإجراء" : "Procedure performance checklist"}</h2><LessonChecklist key={lesson.id} courseSlug={slug} lessonId={lesson.id} lessonSlug={lesson.slug} items={checklist.map((item) => ({ id: item.id, text_ar: item.text_ar, text_en: item.text_en }))} initialDoneIds={[...doneIds]} ar={ar} /></section>}
        {lessonExam && <section className="student-lesson-exam" id="exam"><h2>{ar ? "اختبار الدرس" : "Lesson test"}</h2><p><strong><BilingualText en={lessonExam.title_en} ar={lessonExam.title_ar} /></strong></p><p>{ar ? `درجة النجاح: ${lessonExam.pass_percent}٪ من الدرجة` : `Pass mark: ${lessonExam.pass_percent}% of the score`}{lessonExam.duration_minutes ? (ar ? ` · المدة: ${lessonExam.duration_minutes} دقيقة` : ` · ${lessonExam.duration_minutes} minutes`) : ""}{ar ? ` · المحاولات: ${lessonExam.max_attempts}` : ` · Attempts: ${lessonExam.max_attempts}`}</p>{attemptResult ? <div className="student-exam-result"><p>{attemptResult.pending ? (ar ? "تم تسليم محاولتك — النتيجة بعد التصحيح اليدوي." : "Your attempt was submitted — the result comes after manual grading.") : attemptResult.passed ? (ar ? `أحسنت! نتيجتك ${attemptResult.score}% — ناجح.` : `Well done! You scored ${attemptResult.score}% — passed.`) : (ar ? `نتيجتك ${attemptResult.score}% — لم تحقق درجة النجاح هذه المرة.` : `You scored ${attemptResult.score}% — below the passing grade this time.`)}</p><Link href={`/courses/${slug}/exams/${lessonExam.id}`} className="student-outline-button">{ar ? "عرض تفاصيل النتيجة" : "View result details"}</Link></div> : !checklistDone ? <p className="student-exam-locked">{ar ? "أكمل قائمة أداء الإجراء أولًا لفتح الاختبار." : "Complete the procedure performance checklist first to unlock the test."}</p> : <Link href={`/courses/${slug}/exams/${lessonExam.id}`} className="student-primary-button">{ar ? "ابدأ الاختبار" : "Start the test"}</Link>}</section>}
        <footer className="student-lesson-footer"><div className="student-lesson-pager">{nav.previousSlug ? <Link prefetch href={`/courses/${slug}/lessons/${nav.previousSlug}`} className="student-outline-button">{ar ? "الدرس السابق" : "Previous lesson"}</Link> : <span />}{nav.nextSlug && <Link prefetch href={`/courses/${slug}/lessons/${nav.nextSlug}`} className="student-outline-button">{ar ? "الدرس التالي" : "Next lesson"}</Link>}</div><div className="student-lesson-completion">{completed ? <span className="student-lesson-completed"><IconCheck />{ar ? "أكملت هذا الدرس" : "Lesson completed"}</span> : checklist.length > 0 && !checklistDone ? <span className="student-lesson-locked-note">{ar ? "أكمل قائمة أداء الإجراء لإتمام الدرس." : "Complete the procedure performance checklist to finish the lesson."}</span> : <MarkCompleteButton key={lesson.id} courseSlug={slug} lessonId={lesson.id} lessonSlug={lesson.slug} ar={ar} />}</div></footer>
        </ProtectedContent><Link href="/dashboard" className="student-lesson-back">{ar ? "العودة إلى دوراتي" : "Back to my courses"}</Link>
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
