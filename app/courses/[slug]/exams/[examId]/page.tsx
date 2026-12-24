import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { deriveExamResult, loadChecklistGate, loadEssayQuestionIds } from "@/lib/exam-result";
import { createPrivateMetadata } from "@/lib/seo";
import { createClient } from "@/lib/supabase/server";
import { startExamAction, submitExamAction } from "@/app/exams/actions";
import { BilingualText } from "@/components/bilingual-text";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string; examId: string }>; searchParams: Promise<{ attempt?: string; status?: string; certificate?: string }> };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Soft-404 fix (audit 2026-12-24): unknown course slug / exam id must
 * answer a real 404. Metadata resolves before the sibling loading.tsx
 * streams its 200 shell, so notFound() here sets the status. Published
 * course/exam rows are public reads; a read error falls back to the
 * generic private metadata and the page decides.
 */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const fallback = createPrivateMetadata({
    title: "الامتحان | Nurse Academy",
    description: "صفحة امتحان خاصة بالطالب المسجل — غير مفهرسة.",
    path: "/courses"
  });
  const { slug, examId } = await params;
  if (!UUID.test(examId)) notFound();
  const supabase = await createClient();
  const { data: course, error: courseError } = await supabase
    .from("courses")
    .select("id")
    .eq("slug", slug)
    .eq("status", "published")
    .maybeSingle();
  if (!course) {
    if (!courseError) notFound();
    return fallback;
  }
  const { data: exam, error: examError } = await supabase
    .from("exams")
    .select("id")
    .eq("id", examId)
    .eq("course_id", course.id)
    .eq("status", "published")
    .maybeSingle();
  if (!exam && !examError) notFound();
  return fallback;
}

export default async function StudentExamPage({ params, searchParams }: Props) {
  const user = await requireUser();
  if (!user.roles.includes("student")) redirect("/dashboard");
  const { slug, examId } = await params;
  const query = await searchParams;
  const supabase = await createClient();
  const { data: course } = await supabase.from("courses").select("id,title_ar,title_en,slug").eq("slug", slug).eq("status", "published").maybeSingle();
  if (!course) notFound();
  const { data: exam } = await supabase.from("exams").select("id,lesson_id,title_ar,title_en,instructions_ar,instructions_en,duration_minutes,pass_percent,max_attempts,status").eq("id", examId).eq("course_id", course.id).eq("status", "published").maybeSingle();
  if (!exam) notFound();
  const attemptId = query.attempt;
  const { data: questions } = attemptId ? await supabase.rpc("get_exam_questions", { p_attempt_id: attemptId }) : { data: [] };
  // Result view: the latest submitted/graded attempt, so the student gets
  // their result here too (not only as a one-time notice after submit).
  // H6: essays stay pending until a teacher grades them — derive the
  // result from the essay questions + manual_score entries instead of
  // trusting the auto score the submit RPC stored (see lib/exam-result).
  const { data: attemptRows } = !attemptId ? await supabase
    .from("exam_attempts")
    .select("id,status,score_percent,attempt_number,submitted_at,graded_at,answers")
    .eq("exam_id", exam.id)
    .eq("student_id", user.id)
    .in("status", ["submitted", "graded"])
    .order("attempt_number", { ascending: false })
    .limit(1) : { data: [] as Array<{ id: string; status: string; score_percent: number | null; attempt_number: number; submitted_at: string | null; graded_at: string | null; answers: Record<string, { manual_score?: unknown }> | null }> };
  const latestAttempt = (attemptRows ?? [])[0] ?? null;
  const essayIdsByExam = latestAttempt ? await loadEssayQuestionIds(supabase, [exam.id]) : new Map<string, string[]>();
  const latestResult = latestAttempt
    ? deriveExamResult({
        status: latestAttempt.status,
        scorePercent: latestAttempt.score_percent,
        passPercent: exam.pass_percent,
        essayQuestionIds: essayIdsByExam.get(exam.id) ?? [],
        answers: latestAttempt.answers
      })
    : null;
  // M1: the checklist-before-exam lock is enforced server-side here and
  // in startExamAction (and in start_exam via the sitting SQL) — not
  // only by hiding the button on the lesson page. An attempt already in
  // progress is never blocked; only starting (a new attempt) is gated.
  const checklistGate = !attemptId && exam.lesson_id
    ? await loadChecklistGate(supabase, exam.lesson_id as string, user.id)
    : null;
  const checklistLocked = Boolean(exam.lesson_id) && !attemptId && (!checklistGate || !checklistGate.complete);
  const ar = user.preferredLanguage !== "en";
  const showCertificate = Boolean(query.certificate) && !latestResult?.pending;
  return <main className="section exam-student-page" dir={ar ? "rtl" : "ltr"}><div className="container exam-student-shell"><Link href={`/courses/${slug}`} className="instructor-back">← {ar ? "العودة إلى الدورة" : "Back to course"}</Link><header className="page-heading"><span className="eyebrow"><span className="eyebrow-dot" />NURSE ACADEMY · EXAM</span><h1><BilingualText en={exam.title_en} ar={exam.title_ar} /></h1>{(exam.instructions_en || exam.instructions_ar) && <p><BilingualText en={exam.instructions_en ?? ""} ar={exam.instructions_ar ?? ""} /></p>}<div className="exam-card-meta"><span>{ar ? `درجة النجاح: ${exam.pass_percent}٪ من الدرجة` : `Pass mark: ${exam.pass_percent}% of the score`}</span>{exam.duration_minutes && <span>{ar ? `المدة: ${exam.duration_minutes} دقيقة` : `${exam.duration_minutes} minutes`}</span>}</div></header>{query.status === "passed" && !latestResult?.pending && <div className="builder-notice">أحسنت، اجتزت الامتحان بنجاح.{showCertificate ? <Link href={`/certificates/${query.certificate}`}> عرض الشهادة</Link> : ""}</div>}{query.status === "graded" && !latestResult?.pending && <div className="builder-notice">تم تصحيح المحاولة وحفظ النتيجة في حسابك.</div>}{query.status === "pending-grading" && <div className="builder-notice" role="status">{ar ? "تم تسليم محاولتك بنجاح — النتيجة النهائية بعد تصحيح أسئلة المقال يدويًا." : "Your attempt was submitted — the final result comes after manual grading of the essay questions."}</div>}{query.status === "checklist-incomplete" && <div className="builder-notice" role="status">{ar ? "أكمل قائمة التحقق أولًا لفتح الاختبار." : "Complete the checklist first to unlock the test."}</div>}{!attemptId && latestResult && <div className="student-exam-result" role="status"><h2>{ar ? "نتيجتك" : "Your result"}</h2><p>{latestResult.pending ? (ar ? "تم تسليم محاولتك — النتيجة بعد التصحيح اليدوي لأسئلة المقال." : "Your attempt was submitted — the result comes after manual grading of the essay questions.") : latestResult.passed ? (ar ? `أحسنت! نتيجتك ${latestResult.score}% — ناجح (درجة النجاح ${exam.pass_percent}%).` : `Well done! You scored ${latestResult.score}% — passed (pass mark ${exam.pass_percent}%).`) : (ar ? `نتيجتك ${latestResult.score}% — لم تحقق درجة النجاح ${exam.pass_percent}% هذه المرة. يمكنك إعادة المحاولة حسب المحاولات المتاحة.` : `You scored ${latestResult.score}% — below the ${exam.pass_percent}% pass mark this time. You may retry within your remaining attempts.`)}</p>{showCertificate && <p><Link href={`/certificates/${query.certificate}`}>{ar ? "عرض الشهادة" : "View your certificate"}</Link></p>}</div>}{!attemptId ? checklistLocked ? <div className="student-exam-result" role="status"><p className="student-exam-locked">{ar ? `أكمل قائمة التحقق أولًا لفتح الاختبار${checklistGate ? ` (${checklistGate.done}/${checklistGate.total})` : ""}.` : `Complete the checklist first to unlock the test${checklistGate ? ` (${checklistGate.done}/${checklistGate.total})` : ""}.`}</p>{checklistGate && <Link href={`/courses/${slug}/lessons/${checklistGate.lessonSlug}#checklist`} className="student-primary-button">{ar ? "الذهاب إلى قائمة التحقق" : "Go to the checklist"}</Link>}</div> : <form action={startExamAction}><input type="hidden" name="exam_id" value={exam.id} /><input type="hidden" name="slug" value={slug} /><button className="button button-primary" type="submit">{ar ? (latestAttempt ? "بدء محاولة جديدة" : "بدء الامتحان") : (latestAttempt ? "Start a new attempt" : "Start exam")}</button></form> : <form action={submitExamAction} className="student-exam-form"><input type="hidden" name="attempt_id" value={attemptId} /><input type="hidden" name="exam_id" value={exam.id} /><input type="hidden" name="slug" value={slug} />{(questions ?? []).length === 0 ? <div className="platform-state platform-state-error"><h2>لا يمكن تحميل الأسئلة</h2><p>قد تكون المحاولة غير صالحة أو انتهت.</p></div> : <>{(questions ?? []).map((question: { id: string; question_type: string; prompt_ar: string; prompt_en: string; points: number; options?: string[] }, index: number) => <fieldset className="exam-question-card" key={question.id}><legend>{index + 1}. <BilingualText en={question.prompt_en} ar={question.prompt_ar} /> <small>({question.points} نقطة)</small></legend>{question.question_type === "essay" ? <textarea name={`answer_${question.id}`} rows={5} required /> : <div className="exam-options">{question.question_type === "true_false" ? ["true", "false"].map((value) => <label key={value}><input type="radio" name={`answer_${question.id}`} value={value} required /> {value === "true" ? "True / صح" : "False / خطأ"}</label>) : (question.options ?? []).map((value) => <label key={value}><input type={question.question_type === "multiple_choice" ? "checkbox" : "radio"} name={question.question_type === "multiple_choice" ? `answer_multi_${question.id}` : `answer_${question.id}`} value={value} required={question.question_type !== "multiple_choice"} /> {value}</label>)}</div>}</fieldset>)}<button className="button button-primary" type="submit">{ar ? "إنهاء وتسليم الامتحان" : "Submit exam"}</button></>}</form>}</div></main>;
}
