import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { createPrivateMetadata } from "@/lib/seo";
import { createClient } from "@/lib/supabase/server";
import { startExamAction, submitExamAction } from "@/app/exams/actions";

export const dynamic = "force-dynamic";

export const metadata = createPrivateMetadata({
  title: "الامتحان | Nurse Academy",
  description: "صفحة امتحان خاصة بالطالب المسجل — غير مفهرسة.",
  path: "/courses"
});
type Props = { params: Promise<{ slug: string; examId: string }>; searchParams: Promise<{ attempt?: string; status?: string; certificate?: string }> };

export default async function StudentExamPage({ params, searchParams }: Props) {
  const user = await requireUser();
  if (!user.roles.includes("student")) redirect("/dashboard");
  const { slug, examId } = await params;
  const query = await searchParams;
  const supabase = await createClient();
  const { data: course } = await supabase.from("courses").select("id,title_ar,title_en,slug").eq("slug", slug).eq("status", "published").maybeSingle();
  if (!course) redirect("/dashboard");
  const { data: exam } = await supabase.from("exams").select("id,title_ar,title_en,instructions_ar,instructions_en,duration_minutes,pass_percent,max_attempts,status").eq("id", examId).eq("course_id", course.id).eq("status", "published").maybeSingle();
  if (!exam) redirect(`/courses/${slug}`);
  const attemptId = query.attempt;
  const { data: questions } = attemptId ? await supabase.rpc("get_exam_questions", { p_attempt_id: attemptId }) : { data: [] };
  const ar = user.preferredLanguage !== "en";
  return <main className="section exam-student-page" dir={ar ? "rtl" : "ltr"}><div className="container exam-student-shell"><Link href={`/courses/${slug}`} className="instructor-back">← {ar ? "العودة إلى الدورة" : "Back to course"}</Link><header className="page-heading"><span className="eyebrow"><span className="eyebrow-dot" />NURSE ACADEMY · EXAM</span><h1>{ar ? exam.title_ar : exam.title_en}</h1><p>{ar ? exam.instructions_ar : exam.instructions_en}</p><div className="exam-card-meta"><span>{ar ? `نسبة النجاح: ${exam.pass_percent}%` : `Pass mark: ${exam.pass_percent}%`}</span>{exam.duration_minutes && <span>{ar ? `المدة: ${exam.duration_minutes} دقيقة` : `${exam.duration_minutes} minutes`}</span>}</div></header>{query.status === "passed" && <div className="builder-notice">أحسنت، اجتزت الامتحان بنجاح.{query.certificate ? <Link href={`/certificates/${query.certificate}`}> عرض الشهادة</Link> : ""}</div>}{query.status === "graded" && <div className="builder-notice">تم تصحيح المحاولة وحفظ النتيجة في حسابك.</div>}{!attemptId ? <form action={startExamAction}><input type="hidden" name="exam_id" value={exam.id} /><input type="hidden" name="slug" value={slug} /><button className="button button-primary" type="submit">{ar ? "بدء الامتحان" : "Start exam"}</button></form> : <form action={submitExamAction} className="student-exam-form"><input type="hidden" name="attempt_id" value={attemptId} /><input type="hidden" name="exam_id" value={exam.id} /><input type="hidden" name="slug" value={slug} />{(questions ?? []).length === 0 ? <div className="platform-state platform-state-error"><h2>لا يمكن تحميل الأسئلة</h2><p>قد تكون المحاولة غير صالحة أو انتهت.</p></div> : <>{(questions ?? []).map((question: { id: string; question_type: string; prompt_ar: string; prompt_en: string; points: number; options?: string[] }, index: number) => <fieldset className="exam-question-card" key={question.id}><legend>{index + 1}. {ar ? question.prompt_ar : question.prompt_en} <small>({question.points} نقطة)</small></legend>{question.question_type === "essay" ? <textarea name={`answer_${question.id}`} rows={5} required /> : <div className="exam-options">{question.question_type === "true_false" ? ["true", "false"].map((value) => <label key={value}><input type="radio" name={`answer_${question.id}`} value={value} required /> {value === "true" ? "True / صح" : "False / خطأ"}</label>) : (question.options ?? []).map((value) => <label key={value}><input type={question.question_type === "multiple_choice" ? "checkbox" : "radio"} name={question.question_type === "multiple_choice" ? `answer_multi_${question.id}` : `answer_${question.id}`} value={value} required={question.question_type !== "multiple_choice"} /> {value}</label>)}</div>}</fieldset>)}<button className="button button-primary" type="submit">{ar ? "إنهاء وتسليم الامتحان" : "Submit exam"}</button></>}</form>}</div></main>;
}
