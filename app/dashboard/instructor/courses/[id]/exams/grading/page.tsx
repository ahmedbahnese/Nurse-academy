import type { Metadata } from "next";
import Link from "next/link";
import { requireCourseManager } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { EssayGradingList, type EssayAnswerRow } from "@/components/essay-grading-list";
import { createSeoMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = createSeoMetadata({ title: "تصحيح الإجابات المقالية", description: "تصحيح يدوي لإجابات الامتحانات المقالية بصلاحيات خادمية.", path: "/dashboard/instructor/courses/:id/exams/grading", index: false, follow: false });

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ status?: string }> };

function toRow(value: Record<string, unknown>): EssayAnswerRow {
  const text = (field: string) => (typeof value[field] === "string" ? (value[field] as string) : null);
  const num = (field: string) => (typeof value[field] === "number" ? (value[field] as number) : null);
  return {
    attempt_id: String(value.attempt_id ?? ""),
    attempt_number: typeof value.attempt_number === "number" ? value.attempt_number : 0,
    exam_id: String(value.exam_id ?? ""),
    exam_title_ar: text("exam_title_ar") ?? "",
    question_id: String(value.question_id ?? ""),
    prompt_ar: text("prompt_ar") ?? "",
    prompt_en: text("prompt_en") ?? "",
    points: num("points") ?? 0,
    student_id: String(value.student_id ?? ""),
    student_name: text("student_name") ?? "",
    student_email: text("student_email"),
    answer_text: text("answer_text"),
    manual_score: num("manual_score"),
    manual_feedback: text("manual_feedback"),
    manual_graded_at: text("manual_graded_at"),
    attempt_score_percent: num("attempt_score_percent"),
    submitted_at: text("submitted_at")
  };
}

export default async function EssayGradingPage({ params, searchParams }: Props) {
  const user = await requireCourseManager();
  const { id } = await params;
  const query = await searchParams;
  const supabase = await createClient();
  const { data: course } = await supabase.from("courses").select("id,title_ar,title_en").eq("id", id).maybeSingle();
  if (!course) return <main className="section"><div className="container platform-state platform-state-error"><h1>الدورة غير موجودة</h1></div></main>;
  const dir = user.preferredLanguage === "en" ? "ltr" : "rtl";
  const copy = {
    graded: "تم حفظ الدرجة وإعادة حساب نتيجة المحاولة.",
    "invalid-score": "الدرجة غير صالحة — يجب أن تكون بين 0 ودرجة السؤال.",
    forbidden: "ليست لديك صلاحية تصحيح امتحانات هذه الدورة.",
    "not-gradable": "لا يمكن تصحيح هذه الإجابة — المحاولة غير مفتوحة للتصحيح أو السؤال ليس مقاليًا.",
    "not-found": "تعذّر العثور على المحاولة أو السؤال.",
    "grade-error": "تعذّر حفظ الدرجة. حاول مرة أخرى."
  } as Record<string, string>;

  // The queue comes from the SECURITY DEFINER RPC
  // list_essay_answers_for_grading() (staged migration
  // 20261130030000_grade_essay). Until that migration is applied the RPC
  // does not exist live — show an honest "not enabled yet" state instead
  // of an empty list, so nobody mistakes it for "nothing to grade".
  const { data, error } = await supabase.rpc("list_essay_answers_for_grading", { p_course_id: id });
  const rows: EssayAnswerRow[] = !error && Array.isArray(data) ? data.map((row) => toRow(row as Record<string, unknown>)) : [];

  return <main className="section exam-builder-page" dir={dir}><div className="container">
    <Link href={`/dashboard/instructor/courses/${id}/exams`} className="instructor-back">← العودة إلى الامتحانات وبنك الأسئلة</Link>
    <header className="page-heading"><span className="eyebrow"><span className="eyebrow-dot" />ESSAY GRADING · MANUAL</span><h1>تصحيح الإجابات المقالية</h1><p>{course.title_ar} · الإجابات المقالية تُصحَّح يدويًا بعد تسليم الطالب، ثم تُعاد حساب نتيجة المحاولة كاملة على الخادم.</p></header>
    {query.status && <div className="builder-notice">{copy[query.status] ?? "تعذر تنفيذ العملية."}</div>}
    {error ? (
      <div className="platform-state">
        <h2>التصحيح اليدوي غير مفعّل بعد</h2>
        <p>قائمة الإجابات المقالية تحتاج ترحيل قاعدة البيانات 20261130030000_grade_essay — طبّقه أولًا ثم أعد تحميل هذه الصفحة. لا توجد إجابات معروضة لأن القائمة نفسها غير متاحة بعد، وليس لأنها فارغة.</p>
      </div>
    ) : (
      <EssayGradingList items={rows} courseId={id} dir={dir} />
    )}
  </div></main>;
}
