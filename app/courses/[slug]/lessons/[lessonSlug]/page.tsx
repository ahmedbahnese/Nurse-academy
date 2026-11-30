import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { sanitizeLessonHtml } from "@/lib/sanitize";
import { createClient } from "@/lib/supabase/server";
import { parseVideoUrl } from "@/lib/video";
import { parseChecklist, isChecklistComplete } from "@/lib/checklist";
import { markLessonCompleteAction, toggleChecklistItemAction } from "@/app/dashboard/actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "درس الدورة | Nurse Academy", robots: { index: false, follow: false } };

type Props = { params: Promise<{ slug: string; lessonSlug: string }>; searchParams: Promise<{ status?: string }> };
type CourseSection = { id: string; position: number; title_ar: string; title_en: string };
type CourseLesson = { id: string; section_id: string; slug: string; position: number; title_ar: string; title_en: string; summary_ar: string; summary_en: string; content_ar: string; content_en: string; duration_minutes: number | null; video_url: string | null; video_allow_external: boolean; checklist: unknown };
type CourseResource = { id: string; title_ar: string; title_en: string; resource_type: string; external_url: string | null; storage_path: string | null };
type LessonExam = { id: string; title_ar: string; title_en: string; duration_minutes: number | null; pass_percent: number; max_attempts: number };
type ExamAttempt = { id: string; status: string; score_percent: number | null; attempt_number: number; submitted_at: string | null; graded_at: string | null };

export default async function EnrolledLessonPage({ params, searchParams }: Props) {
  const user = await requireUser();
  if (!user.roles.includes("student")) redirect("/dashboard");
  const [{ slug, lessonSlug }, query] = await Promise.all([params, searchParams]);
  const supabase = await createClient();
  const { data: course } = await supabase.from("courses").select("id,title_ar,title_en,slug").eq("slug", slug).eq("status", "published").maybeSingle();
  if (!course) notFound();

  const { data: enrollment } = await supabase.from("course_enrollments").select("id").eq("course_id", course.id).eq("student_id", user.id).in("status", ["active", "completed"]).limit(1).maybeSingle();
  if (!enrollment) redirect("/dashboard?access=course-required");

  const { data: sectionRows } = await supabase.from("course_sections").select("id,position,title_ar,title_en").eq("course_id", course.id).order("position", { ascending: true }).limit(500);
  const sections = (sectionRows ?? []) as CourseSection[];
  if (!sections.length) notFound();
  const sectionIds = sections.map((section) => section.id);
  const { data: lessonRows } = await supabase
    .from("course_lessons")
    .select("id,section_id,slug,position,title_ar,title_en,summary_ar,summary_en,content_ar,content_en,duration_minutes,video_url,video_allow_external,checklist")
    .in("section_id", sectionIds)
    .eq("status", "published")
    .order("position", { ascending: true })
    .limit(1000);
  const lessons = (lessonRows ?? []) as CourseLesson[];
  const sectionPosition = new Map(sections.map((section) => [section.id, section.position]));
  lessons.sort((a, b) => (sectionPosition.get(a.section_id) ?? 0) - (sectionPosition.get(b.section_id) ?? 0) || a.position - b.position);
  const lesson = lessons.find((item) => item.slug === lessonSlug);
  if (!lesson) notFound();

  const [{ data: ownProgress }, { data: resourceRows }, { data: examRows }, { data: doneRows }] = await Promise.all([
    supabase.from("learning_progress").select("id,progress_percent,completed_at,updated_at").eq("student_id", user.id).eq("lesson_id", lesson.id).order("updated_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("lesson_resources").select("id,title_ar,title_en,resource_type,external_url,storage_path").eq("lesson_id", lesson.id).order("position", { ascending: true }).limit(100),
    supabase.from("exams").select("id,title_ar,title_en,duration_minutes,pass_percent,max_attempts").eq("course_id", course.id).eq("lesson_id", lesson.id).eq("status", "published").order("created_at", { ascending: true }).limit(5),
    supabase.from("lesson_checklist_progress").select("item_id").eq("student_id", user.id).eq("lesson_id", lesson.id).eq("done", true).limit(500),
  ]);
  const completed = Boolean(ownProgress?.completed_at || Number(ownProgress?.progress_percent ?? 0) >= 100);
  const ar = user.preferredLanguage !== "en";
  const section = sections.find((item) => item.id === lesson.section_id);
  const index = lessons.findIndex((item) => item.id === lesson.id);
  const previous = index > 0 ? lessons[index - 1] : null;
  const next = index >= 0 && index < lessons.length - 1 ? lessons[index + 1] : null;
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
    return { ...resource, href };
  });
  const title = ar ? lesson.title_ar : lesson.title_en;
  const courseTitle = ar ? course.title_ar : course.title_en;
  const status = query.status === "completed" ? (ar ? "تم حفظ إكمال الدرس." : "Lesson completion saved.") : query.status === "checklist-saved" ? (ar ? "تم حفظ قائمة التحقق." : "Checklist saved.") : query.status === "checklist-incomplete" ? (ar ? "أكمل كل بنود قائمة التحقق أولًا." : "Complete every checklist item first.") : query.status === "error" ? (ar ? "تعذر حفظ التقدم. تحقق من التسجيل وحاول مجددًا." : "Progress could not be saved. Check your enrollment and try again.") : "";
  const content = ar ? lesson.content_ar : lesson.content_en;
  const summary = ar ? lesson.summary_ar : lesson.summary_en;
  // Content is sanitized on save (create + update). Sanitize again at render so
  // rows stored before sanitization can never reach the learner raw. Plain-text
  // rows (no HTML tags) keep the old paragraph rendering.
  const sanitizedContent = content ? sanitizeLessonHtml(content) : "";
  const hasRichContent = /<[a-z][\s\S]*>/i.test(sanitizedContent);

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
      .select("id,status,score_percent,attempt_number,submitted_at,graded_at")
      .eq("exam_id", lessonExam.id)
      .eq("student_id", user.id)
      .order("attempt_number", { ascending: false })
      .limit(1);
    latestAttempt = (attemptRows ?? [])[0] as ExamAttempt | undefined ?? null;
  }
  const attemptResult = latestAttempt && latestAttempt.status !== "in_progress"
    ? latestAttempt.score_percent !== null
      ? { score: latestAttempt.score_percent, passed: latestAttempt.score_percent >= Number(lessonExam?.pass_percent ?? 60), pending: false }
      : { score: null, passed: false, pending: true }
    : null;

  return <div className="student-lesson-page" dir={ar ? "rtl" : "ltr"}>
    <div className="student-lesson-shell">
      <div className="student-lesson-breadcrumbs"><Link href="/dashboard">{ar ? "لوحة الطالب" : "Student dashboard"}</Link><span>›</span><Link href={`/courses/${course.slug}`}>{courseTitle}</Link><span>›</span><span>{title}</span></div>
      <header className="student-lesson-heading"><span className="student-overline">{section ? (ar ? section.title_ar : section.title_en) : ""}</span><h1>{title}</h1>{summary && <p>{summary}</p>}<div className="student-lesson-meta">{lesson.duration_minutes !== null && <span><IconClock />{lesson.duration_minutes} {ar ? "دقيقة" : "min"}</span>}<span>{index + 1} / {lessons.length} {ar ? "درس" : "lessons"}</span></div></header>
      {status && <p className={`student-lesson-notice ${query.status === "error" || query.status === "checklist-incomplete" ? "is-error" : ""}`} role="status">{status}</p>}
      {videoPlayable && <section className="student-lesson-video"><h2>{ar ? "فيديو الدرس" : "Lesson video"}</h2><div className="lesson-video-player">{video.kind === "direct" ? <video src={video.embedUrl!} controls preload="metadata" /> : <iframe src={video.embedUrl!} title={title} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen />}</div>{lesson.video_allow_external && video.watchUrl && <p><a href={video.watchUrl} target="_blank" rel="noreferrer">{ar ? "فتح الفيديو في مصدره ↗" : "Open the video at its source ↗"}</a></p>}</section>}
      <article className="student-lesson-content">{sanitizedContent ? (hasRichContent ? <div dangerouslySetInnerHTML={{ __html: sanitizedContent }} /> : sanitizedContent.split(/\n{2,}/).map((paragraph, i) => <p key={i}>{paragraph}</p>)) : <p className="student-lesson-no-content">{ar ? "لم يضف ناشر الدورة محتوى نصيًا لهذا الدرس بعد." : "The course publisher has not added lesson text yet."}</p>}</article>
      {safeResources.length > 0 && <section className="student-lesson-resources"><h2>{ar ? "موارد الدرس" : "Lesson resources"}</h2><ul>{safeResources.map((resource) => <li key={resource.id}>{resource.resource_type === "video" && resource.href ? <><video src={resource.href} controls preload="metadata" /><span>{ar ? resource.title_ar : resource.title_en}</span></> : resource.href ? <a href={resource.href} target="_blank" rel="noreferrer">{ar ? resource.title_ar : resource.title_en}<span>{ar ? "فتح المورد ↗" : "Open resource ↗"}</span></a> : <span>{ar ? resource.title_ar : resource.title_en}</span>}</li>)}</ul></section>}
      {checklist.length > 0 && <section className="student-lesson-checklist"><h2>{ar ? "قائمة التحقق" : "Checklist"}</h2><p>{ar ? `أكمل كل البنود لفتح اختبار الدرس (${doneIds.size}/${checklist.length}).` : `Complete every item to unlock the lesson test (${doneIds.size}/${checklist.length}).`}</p><ul>{checklist.map((item) => {
        const itemDone = doneIds.has(item.id);
        return <li key={item.id} className={itemDone ? "is-done" : ""}><form action={toggleChecklistItemAction}><input type="hidden" name="course_slug" value={slug} /><input type="hidden" name="lesson_id" value={lesson.id} /><input type="hidden" name="lesson_slug" value={lesson.slug} /><input type="hidden" name="item_id" value={item.id} /><input type="hidden" name="done" value={itemDone ? "false" : "true"} /><button type="submit" className="checklist-toggle" aria-pressed={itemDone}>{itemDone ? "✓" : "○"}</button></form><span>{ar ? item.text_ar || item.text_en : item.text_en || item.text_ar}</span></li>;
      })}</ul></section>}
      {lessonExam && <section className="student-lesson-exam"><h2>{ar ? "اختبار الدرس" : "Lesson test"}</h2><p><strong>{ar ? lessonExam.title_ar : lessonExam.title_en}</strong></p><p>{ar ? `نسبة النجاح: ${lessonExam.pass_percent}%` : `Pass mark: ${lessonExam.pass_percent}%`}{lessonExam.duration_minutes ? (ar ? ` · المدة: ${lessonExam.duration_minutes} دقيقة` : ` · ${lessonExam.duration_minutes} minutes`) : ""}{ar ? ` · المحاولات: ${lessonExam.max_attempts}` : ` · Attempts: ${lessonExam.max_attempts}`}</p>{attemptResult ? <div className="student-exam-result"><p>{attemptResult.pending ? (ar ? "تم تسليم محاولتك — النتيجة بعد التصحيح اليدوي." : "Your attempt was submitted — the result comes after manual grading.") : attemptResult.passed ? (ar ? `أحسنت! نتيجتك ${attemptResult.score}% — ناجح.` : `Well done! You scored ${attemptResult.score}% — passed.`) : (ar ? `نتيجتك ${attemptResult.score}% — لم تحقق درجة النجاح هذه المرة.` : `You scored ${attemptResult.score}% — below the passing grade this time.`)}</p><Link href={`/courses/${slug}/exams/${lessonExam.id}`} className="student-outline-button">{ar ? "عرض تفاصيل النتيجة" : "View result details"}</Link></div> : !checklistDone ? <p className="student-exam-locked">{ar ? "أكمل قائمة التحقق أولًا لفتح الاختبار." : "Complete the checklist first to unlock the test."}</p> : <Link href={`/courses/${slug}/exams/${lessonExam.id}`} className="student-primary-button">{ar ? "ابدأ الاختبار" : "Start the test"}</Link>}</section>}
      <footer className="student-lesson-footer"><div className="student-lesson-pager">{previous ? <Link href={`/courses/${slug}/lessons/${previous.slug}`} className="student-outline-button">{ar ? "الدرس السابق" : "Previous lesson"}</Link> : <span />}{next && <Link href={`/courses/${slug}/lessons/${next.slug}`} className="student-outline-button">{ar ? "الدرس التالي" : "Next lesson"}</Link>}</div><div className="student-lesson-completion">{completed ? <span className="student-lesson-completed"><IconCheck />{ar ? "أكملت هذا الدرس" : "Lesson completed"}</span> : checklist.length > 0 && !checklistDone ? <span className="student-lesson-locked-note">{ar ? "أكمل قائمة التحقق لإتمام الدرس." : "Complete the checklist to finish the lesson."}</span> : <form action={markLessonCompleteAction}><input type="hidden" name="course_slug" value={slug} /><input type="hidden" name="lesson_id" value={lesson.id} /><input type="hidden" name="lesson_slug" value={lesson.slug} /><button type="submit" className="student-primary-button">{ar ? "إتمام الدرس وحفظ التقدم" : "Mark complete and save progress"}</button></form>}</div></footer>
      <Link href="/dashboard" className="student-lesson-back">{ar ? "العودة إلى دوراتي" : "Back to my courses"}</Link>
    </div>
  </div>;
}

function IconClock() { return <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>; }
function IconCheck() { return <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 4 4L19 6" /></svg>; }
