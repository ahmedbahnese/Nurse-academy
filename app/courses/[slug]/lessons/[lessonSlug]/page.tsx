import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { sanitizeLessonHtml } from "@/lib/sanitize";
import { createClient } from "@/lib/supabase/server";
import { markLessonCompleteAction } from "@/app/dashboard/actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "درس الدورة | Nurse Academy", robots: { index: false, follow: false } };

type Props = { params: Promise<{ slug: string; lessonSlug: string }>; searchParams: Promise<{ status?: string }> };
type CourseSection = { id: string; position: number; title_ar: string; title_en: string };
type CourseLesson = { id: string; section_id: string; slug: string; position: number; title_ar: string; title_en: string; summary_ar: string; summary_en: string; content_ar: string; content_en: string; duration_minutes: number | null };
type CourseResource = { id: string; title_ar: string; title_en: string; resource_type: string; external_url: string | null; storage_path: string | null };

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
    .select("id,section_id,slug,position,title_ar,title_en,summary_ar,summary_en,content_ar,content_en,duration_minutes")
    .in("section_id", sectionIds)
    .eq("status", "published")
    .order("position", { ascending: true })
    .limit(1000);
  const lessons = (lessonRows ?? []) as CourseLesson[];
  const sectionPosition = new Map(sections.map((section) => [section.id, section.position]));
  lessons.sort((a, b) => (sectionPosition.get(a.section_id) ?? 0) - (sectionPosition.get(b.section_id) ?? 0) || a.position - b.position);
  const lesson = lessons.find((item) => item.slug === lessonSlug);
  if (!lesson) notFound();

  const [{ data: ownProgress }, { data: resourceRows }] = await Promise.all([
    supabase.from("learning_progress").select("id,progress_percent,completed_at,updated_at").eq("student_id", user.id).eq("lesson_id", lesson.id).order("updated_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("lesson_resources").select("id,title_ar,title_en,resource_type,external_url,storage_path").eq("lesson_id", lesson.id).order("position", { ascending: true }).limit(100)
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
  const status = query.status === "completed" ? (ar ? "تم حفظ إكمال الدرس." : "Lesson completion saved.") : query.status === "error" ? (ar ? "تعذر حفظ التقدم. تحقق من التسجيل وحاول مجددًا." : "Progress could not be saved. Check your enrollment and try again.") : "";
  const content = ar ? lesson.content_ar : lesson.content_en;
  const summary = ar ? lesson.summary_ar : lesson.summary_en;
  // Content is sanitized on save (create + update). Sanitize again at render so
  // rows stored before sanitization can never reach the learner raw. Plain-text
  // rows (no HTML tags) keep the old paragraph rendering.
  const sanitizedContent = content ? sanitizeLessonHtml(content) : "";
  const hasRichContent = /<[a-z][\s\S]*>/i.test(sanitizedContent);

  return <div className="student-lesson-page" dir={ar ? "rtl" : "ltr"}>
    <div className="student-lesson-shell">
      <div className="student-lesson-breadcrumbs"><Link href="/dashboard">{ar ? "لوحة الطالب" : "Student dashboard"}</Link><span>›</span><Link href={`/courses/${course.slug}`}>{courseTitle}</Link><span>›</span><span>{title}</span></div>
      <header className="student-lesson-heading"><span className="student-overline">{section ? (ar ? section.title_ar : section.title_en) : ""}</span><h1>{title}</h1>{summary && <p>{summary}</p>}<div className="student-lesson-meta">{lesson.duration_minutes !== null && <span><IconClock />{lesson.duration_minutes} {ar ? "دقيقة" : "min"}</span>}<span>{index + 1} / {lessons.length} {ar ? "درس" : "lessons"}</span></div></header>
      {status && <p className={`student-lesson-notice ${query.status === "error" ? "is-error" : ""}`} role="status">{status}</p>}
      <article className="student-lesson-content">{sanitizedContent ? (hasRichContent ? <div dangerouslySetInnerHTML={{ __html: sanitizedContent }} /> : sanitizedContent.split(/\n{2,}/).map((paragraph, i) => <p key={i}>{paragraph}</p>)) : <p className="student-lesson-no-content">{ar ? "لم يضف ناشر الدورة محتوى نصيًا لهذا الدرس بعد." : "The course publisher has not added lesson text yet."}</p>}</article>
      {safeResources.length > 0 && <section className="student-lesson-resources"><h2>{ar ? "موارد الدرس" : "Lesson resources"}</h2><ul>{safeResources.map((resource) => <li key={resource.id}>{resource.href ? <a href={resource.href} target="_blank" rel="noreferrer">{ar ? resource.title_ar : resource.title_en}<span>{ar ? "فتح المورد ↗" : "Open resource ↗"}</span></a> : <span>{ar ? resource.title_ar : resource.title_en}</span>}</li>)}</ul></section>}
      <footer className="student-lesson-footer"><div className="student-lesson-pager">{previous ? <Link href={`/courses/${slug}/lessons/${previous.slug}`} className="student-outline-button">{ar ? "الدرس السابق" : "Previous lesson"}</Link> : <span />}{next && <Link href={`/courses/${slug}/lessons/${next.slug}`} className="student-outline-button">{ar ? "الدرس التالي" : "Next lesson"}</Link>}</div><div className="student-lesson-completion">{completed ? <span className="student-lesson-completed"><IconCheck />{ar ? "أكملت هذا الدرس" : "Lesson completed"}</span> : <form action={markLessonCompleteAction}><input type="hidden" name="course_slug" value={slug} /><input type="hidden" name="lesson_id" value={lesson.id} /><input type="hidden" name="lesson_slug" value={lesson.slug} /><button type="submit" className="student-primary-button">{ar ? "إتمام الدرس وحفظ التقدم" : "Mark complete and save progress"}</button></form>}</div></footer>
      <Link href="/dashboard" className="student-lesson-back">{ar ? "العودة إلى دوراتي" : "Back to my courses"}</Link>
    </div>
  </div>;
}

function IconClock() { return <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>; }
function IconCheck() { return <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 4 4L19 6" /></svg>; }
