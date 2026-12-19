import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { createPrivateMetadata } from "@/lib/seo";
import { createClient } from "@/lib/supabase/server";
import { startExamAction, submitExamAction } from "@/app/exams/actions";
import { BilingualText } from "@/components/bilingual-text";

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
  // Result view: the latest submitted/graded attempt, so the student gets
  // their result here too (not only as a one-time notice after submit).
  // Essays stay pending until a teacher grades them — score is null then.
  const { data: attemptRows } = !attemptId ? await supabase
    .from("exam_attempts")
    .select("id,status,score_percent,attempt_number,submitted_at,graded_at")
    .eq("exam_id", exam.id)
    .eq("student_id", user.id)
    .in("status", ["submitted", "graded"])
    .order("attempt_number", { ascending: false })
    .limit(1) : { data: [] as Array<{ id: string; status: string; score_percent: number | null; attempt_number: number; submitted_at: string | null; graded_at: string | null }> };
  const latestAttempt = (attemptRows ?? [])[0] ?? null;
  const latestResult = latestAttempt
    ? latestAttempt.score_percent !== null
      ? { score: latestAttempt.score_percent, passed: latestAttempt.score_percent >= Number(exam.pass_percent), pending: false }
      : { score: null, passed: false, pending: true }
    : null;
  const ar = user.preferredLanguage !== "en";
  return <main className="section exam-student-page" dir={ar ? "rtl" : "ltr"}><div className="container exam-student-shell"><Link href={`/courses/${slug}`} className="instructor-back">← {ar ? "العودة إلى الدورة" : "Back to course"}</Link><header className="page-heading"><span className="eyebrow"><span className="eyebrow-dot" />NURSE ACADEMY · EXAM</span><h1><BilingualText en={exam.title_en} ar={exam.title_ar} /></h1>{(exam.instructions_en || exam.instructions_ar) && <p><BilingualText en={exam.instructions_en ?? ""} ar={exam.instructions_ar ?? ""} /></p>}<div className="exam-card-meta"><span>{ar ? `درجة النجاح: ${exam.pass_percent}٪ من الدرجة` : `Pass mark: ${exam.pass_percent}% of the score`}</span>{exam.duration_minutes && <span>{ar ? `المدة: ${exam.duration_minutes} دقيقة` : `${exam.duration_minutes} minutes`}</span>}</div></header>{query.status === "passed" && <div className="builder-notice">أحسنت، اجتزت الامتحان بنجاح.{query.certificate ? <Link href={`/certificates/${query.certificate}`}> عرض الشهادة</Link> : ""}</div>}{query.status === "graded" && <div className="builder-notice">تم تصحيح المحاولة وحفظ النتيجة في حسابك.</div>}{!attemptId && latestResult && <div className="student-exam-result" role="status"><h2>{ar ? "نتيجتك" : "Your result"}</h2><p>{latestResult.pending ? (ar ? "تم تسليم محاولتك — النتيجة بعد التصحيح اليدوي لأسئلة المقال." : "Your attempt was submitted — the result comes after manual grading of the essay questions.") : latestResult.passed ? (ar ? `أحسنت! نتيجتك ${latestResult.score}% — ناجح (درجة النجاح ${exam.pass_percent}%).` : `Well done! You scored ${latestResult.score}% — passed (pass mark ${exam.pass_percent}%).`) : (ar ? `نتيجتك ${latestResult.score}% — لم تحقق درجة النجاح ${exam.pass_percent}% هذه المرة. يمكنك إعادة المحاولة حسب المحاولات المتاحة.` : `You scored ${latestResult.score}% — below the ${exam.pass_percent}% pass mark this time. You may retry within your remaining attempts.`)}</p>{query.certificate && <p><Link href={`/certificates/${query.certificate}`}>{ar ? "عرض الشهادة" : "View your certificate"}</Link></p>}</div>}{!attemptId ? <form action={startExamAction}><input type="hidden" name="exam_id" value={exam.id} /><input type="hidden" name="slug" value={slug} /><button className="button button-primary" type="submit">{ar ? (latestAttempt ? "بدء محاولة جديدة" : "بدء الامتحان") : (latestAttempt ? "Start a new attempt" : "Start exam")}</button></form> : <form action={submitExamAction} className="student-exam-form"><input type="hidden" name="attempt_id" value={attemptId} /><input type="hidden" name="exam_id" value={exam.id} /><input type="hidden" name="slug" value={slug} />{(questions ?? []).length === 0 ? <div className="platform-state platform-state-error"><h2>لا يمكن تحميل الأسئلة</h2><p>قد تكون المحاولة غير صالحة أو انتهت.</p></div> : <>{(questions ?? []).map((question: { id: string; question_type: string; prompt_ar: string; prompt_en: string; points: number; options?: string[] }, index: number) => <fieldset className="exam-question-card" key={question.id}><legend>{index + 1}. <BilingualText en={question.prompt_en} ar={question.prompt_ar} /> <small>({question.points} نقطة)</small></legend>{question.question_type === "essay" ? <textarea name={`answer_${question.id}`} rows={5} required /> : <div className="exam-options">{question.question_type === "true_false" ? ["true", "false"].map((value) => <label key={value}><input type="radio" name={`answer_${question.id}`} value={value} required /> {value === "true" ? "True / صح" : "False / خطأ"}</label>) : (question.options ?? []).map((value) => <label key={value}><input type={question.question_type === "multiple_choice" ? "checkbox" : "radio"} name={question.question_type === "multiple_choice" ? `answer_multi_${question.id}` : `answer_${question.id}`} value={value} required={question.question_type !== "multiple_choice"} /> {value}</label>)}</div>}</fieldset>)}<button className="button button-primary" type="submit">{ar ? "إنهاء وتسليم الامتحان" : "Submit exam"}</button></>}</form>}</div></main>;
}
