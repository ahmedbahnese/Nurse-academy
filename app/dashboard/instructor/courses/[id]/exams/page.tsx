import type { Metadata } from "next";
import Link from "next/link";
import { requireCourseManager } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createExamAction, updateExamStatusAction } from "@/app/exams/actions";
import { ExamFormBuilder, type BuilderQuestion } from "@/components/exam-form-builder";
import { createSeoMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = createSeoMetadata({ title: "بنك الأسئلة والامتحانات", description: "إنشاء وإدارة الامتحانات والأسئلة بصلاحيات خادمية.", path: "/dashboard/instructor/courses/:id/exams", index: false, follow: false });

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ status?: string }> };

export default async function ExamBuilderPage({ params, searchParams }: Props) {
  const user = await requireCourseManager();
  const { id } = await params;
  const query = await searchParams;
  const supabase = await createClient();
  const [{ data: course }, { data: exams }] = await Promise.all([
    supabase.from("courses").select("id,title_ar,title_en").eq("id", id).maybeSingle(),
    supabase.from("exams").select("id,title_ar,title_en,instructions_ar,instructions_en,duration_minutes,pass_percent,max_attempts,status").eq("course_id", id).order("created_at", { ascending: false }).limit(100)
  ]);
  if (!course) return <main className="section"><div className="container platform-state platform-state-error"><h1>الدورة غير موجودة</h1></div></main>;
  const examIds = (exams ?? []).map((exam) => exam.id);
  // answer_key is not readable via table select (revoked for authenticated);
  // managers read questions through the SECURITY DEFINER RPC instead.
  type ManagerQuestion = { id: string; exam_id: string; question_type: string; prompt_ar: string; prompt_en: string; points: number; position: number; options: unknown; answer_key: unknown };
  const { data: questions } = examIds.length ? await supabase.rpc("get_exam_questions_for_manager", { p_exam_ids: examIds }) as { data: ManagerQuestion[] | null } : { data: [] as ManagerQuestion[] };
  const copy = { "exam-saved": "تم إنشاء الامتحان كمسودة.", "exam-updated": "تم تحديث حالة الامتحان.", "question-saved": "تمت إضافة السؤال إلى بنك الأسئلة.", "questions-saved": "تم حفظ كل الأسئلة بالترتيب الظاهر.", "questions-saved-no-translation": "تم حفظ الأسئلة، لكن الترجمة التلقائية للإنجليزية لم تنجح لبعضها — أكملها يدويًا.", "exam-has-attempts": "لا يمكن استبدال أسئلة هذا الامتحان — له محاولات مسلَّمة من قبل، وحمايةً لسجل الدرجات يبقى كما هو.", "questions-invalid": "بيانات الأسئلة غير صالحة — راجع كل سؤال وتأكد من تحديد إجابة صحيحة.", "publish-incomplete": "أضف سؤالًا واحدًا على الأقل قبل نشر الامتحان." } as Record<string, string>;
  return <main className="section exam-builder-page" dir={user.preferredLanguage === "en" ? "ltr" : "rtl"}><div className="container">
    <Link href={`/dashboard/instructor/courses/${id}`} className="instructor-back">← العودة إلى منشئ الدورة</Link>
    <header className="page-heading"><span className="eyebrow"><span className="eyebrow-dot" />EXAM BUILDER · SERVER GRADED</span><h1>الامتحانات وبنك الأسئلة</h1><p>{course.title_ar} · لا تُرسل الإجابات الصحيحة إلى الطالب.</p></header>
    {query.status && <div className="builder-notice">{copy[query.status] ?? "تعذر تنفيذ العملية."}</div>}
    <p><Link href={`/dashboard/instructor/courses/${id}/exams/grading`} className="button button-secondary">تصحيح الإجابات المقالية</Link></p>
    <p>الأسئلة المقالية تُصحَّح يدويًا بعد تسليم الطالب؛ نشر امتحان فيه أسئلة مقالية مسموح الآن.</p>
    <section className="detail-card exam-create-card"><h2>إنشاء امتحان</h2><form action={createExamAction} className="form-grid"><input type="hidden" name="course_id" value={id} /><label>العنوان بالعربية<input name="title_ar" required maxLength={160} /></label><label>العنوان بالإنجليزية<input name="title_en" required maxLength={160} /></label><label>المدة بالدقائق<input name="duration_minutes" type="number" min="1" /></label><label>نسبة النجاح<input name="pass_percent" type="number" min="0" max="100" defaultValue="60" /></label><label>عدد المحاولات<input name="max_attempts" type="number" min="1" defaultValue="1" /></label><label className="form-field form-field-wide">التعليمات بالعربية<textarea name="instructions_ar" maxLength={5000} /></label><label className="form-field form-field-wide">التعليمات بالإنجليزية<textarea name="instructions_en" maxLength={5000} /></label><div><button className="button button-primary" type="submit">إنشاء مسودة</button></div></form></section>
    <section className="exam-list">{(exams ?? []).length === 0 ? <div className="platform-state"><h2>لا توجد امتحانات بعد</h2><p>أنشئ أول امتحان ثم أضف الأسئلة من بنك الأسئلة.</p></div> : (exams ?? []).map((exam) => { const examQuestions = (questions ?? []).filter((question) => question.exam_id === exam.id).sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
        const builderQuestions: BuilderQuestion[] = examQuestions.map((question) => {
          const key = (question as { answer_key?: { answer?: string; answers?: string[] } }).answer_key;
          const options = Array.isArray((question as { options?: unknown }).options) ? ((question as { options: string[] }).options) : [];
          return {
            question_type: question.question_type as BuilderQuestion["question_type"],
            prompt_ar: question.prompt_ar,
            prompt_en: question.prompt_en,
            options,
            correct: key?.answer ? [key.answer] : (key?.answers ?? []),
            points: question.points,
          };
        });
        return <article className="detail-card exam-card" key={exam.id}><div className="exam-card-heading"><div><span className="section-kicker">{examQuestions.length} أسئلة</span><h2>{exam.title_ar}</h2><p>{exam.instructions_ar || "لا توجد تعليمات إضافية."}</p></div><span className={`status-pill status-${exam.status}`}>{exam.status}</span></div><div className="exam-card-meta"><span>النجاح: {exam.pass_percent}%</span><span>المحاولات: {exam.max_attempts}</span>{exam.duration_minutes && <span>المدة: {exam.duration_minutes} دقيقة</span>}{examQuestions.some((question) => question.question_type === "essay") && <span>يحتوي على أسئلة مقالية — تُصحَّح يدويًا بعد التسليم.</span>}</div><form action={updateExamStatusAction} className="inline-form"><input type="hidden" name="course_id" value={id} /><input type="hidden" name="exam_id" value={exam.id} /><select name="status" defaultValue={exam.status}><option value="draft">مسودة</option><option value="published">منشور</option><option value="archived">مؤرشف</option></select><button className="button button-secondary button-small" type="submit">حفظ الحالة</button></form><div className="question-list">{examQuestions.map((question) => <div className="question-row" key={question.id}><span>{question.position + 1}</span><div><strong>{question.prompt_ar}</strong><small>{question.question_type} · {question.points} نقطة</small></div></div>)}</div><ExamFormBuilder courseId={id} examId={exam.id} initialQuestions={builderQuestions} /></article>; })}</section>
  </div></main>;
}
