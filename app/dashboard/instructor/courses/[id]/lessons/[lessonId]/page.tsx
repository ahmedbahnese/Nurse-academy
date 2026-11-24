import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { sanitizeLessonHtml } from "@/lib/sanitize";
import LessonEditor from "@/components/lesson-editor";
import { deleteLessonResourceAction, updateLessonContentAction, uploadLessonResourceAction } from "@/app/dashboard/instructor/actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "تحرير الدرس | Nurse Academy", robots: { index: false, follow: false } };
type Props = { params: Promise<{ id: string; lessonId: string }>; searchParams: Promise<{ status?: string }> };

export default async function LessonEditorPage({ params, searchParams }: Props) {
  await requireRole("teacher");
  const { id, lessonId } = await params;
  const query = await searchParams;
  const supabase = await createClient();
  const { data: lesson } = await supabase.from("course_lessons").select("id,section_id,title_ar,title_en,slug,summary_ar,summary_en,content_ar,content_en,lesson_type,status").eq("id", lessonId).maybeSingle();
  if (!lesson) notFound();
  const { data: section } = await supabase.from("course_sections").select("id,course_id,title_ar,title_en").eq("id", lesson.section_id).eq("course_id", id).maybeSingle();
  if (!section) notFound();
  const { data: course } = await supabase.from("courses").select("id,title_ar,title_en").eq("id", id).maybeSingle();
  if (!course) notFound();
  const { data: resources } = await supabase.from("lesson_resources").select("id,title_ar,title_en,resource_type,storage_path").eq("lesson_id", lessonId).order("position", { ascending: true }).limit(500);
  const status = query.status === "lesson-updated" ? "تم حفظ المحتوى بعد التعقيم." : query.status === "resource-deleted" ? "تم حذف المورد من Storage والسجل." : query.status ? "تعذر تنفيذ العملية المطلوبة." : "";
  const previewArabic = sanitizeLessonHtml(lesson.content_ar || "<p>لا يوجد محتوى بعد.</p>");
  return <main className="section instructor-builder" dir="rtl"><div className="container">
    <Link href={`/dashboard/instructor/courses/${id}`} className="instructor-back">← العودة إلى منشئ الدورة</Link>
    <header className="builder-header"><div><span className="instructor-kicker">LESSON EDITOR · TIPTAP · SANITIZED</span><h1>{lesson.title_ar}</h1><p>{course.title_ar} / {section.title_ar}</p></div><span className={`instructor-status instructor-status-${lesson.status}`}>{lesson.status}</span></header>
    {status && <div className="builder-notice">{status}</div>}
    <section className="builder-panel"><h2>بيانات ومحتوى الدرس</h2><div className="lesson-editor-meta"><span>Slug: {lesson.slug}</span><span>النوع: {lesson.lesson_type}</span><span>المحتوى يُعقّم عند الحفظ والعرض</span></div><LessonEditor courseId={id} lessonId={lesson.id} titleArabic={lesson.title_ar} titleEnglish={lesson.title_en} slug={lesson.slug} status={lesson.status} summaryArabic={lesson.summary_ar} summaryEnglish={lesson.summary_en} initialArabic={lesson.content_ar} initialEnglish={lesson.content_en} action={updateLessonContentAction} /></section>
    <section className="builder-panel"><div className="builder-panel-heading"><div><h2>المعاينة الفعلية للطالب</h2><p>هذه المعاينة تستخدم HTML معقّمًا، وتمنع JavaScript والروابط الخطرة وevent handlers.</p></div></div><article className="lesson-preview" dangerouslySetInnerHTML={{ __html: previewArabic }} /></section>
    <section className="builder-panel"><div className="builder-panel-heading"><div><h2>مواد الدرس</h2><p>الملفات خاصة، والحذف يتحقق من ارتباط المورد بالدورة على الخادم قبل حذف Storage والسجل.</p></div><form action={uploadLessonResourceAction} className="builder-upload-form" encType="multipart/form-data"><input type="hidden" name="course_id" value={id} /><input type="hidden" name="lesson_id" value={lessonId} /><label>رفع ملف خاص<input name="file" type="file" accept="application/pdf,image/jpeg,image/png,image/webp,audio/mpeg,audio/wav,video/mp4,video/webm" required /></label><button className="button button-secondary" type="submit">رفع</button></form></div><div className="resource-manager-list">{(resources ?? []).length === 0 ? <p className="platform-muted">لا توجد مواد مرتبطة بهذا الدرس.</p> : (resources ?? []).map((resource) => <div className="resource-manager-item" key={resource.id}><div><strong>{resource.title_ar}</strong><small>{resource.resource_type} · {resource.storage_path ? "Private Storage" : "بدون مسار تخزين"}</small></div><form action={deleteLessonResourceAction}><input type="hidden" name="course_id" value={id} /><input type="hidden" name="resource_id" value={resource.id} /><button className="button button-danger button-small" type="submit">حذف المورد</button></form></div>)}</div></section>
  </div></main>;
}
