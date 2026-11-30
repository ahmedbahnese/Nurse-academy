import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createSeoMetadata } from "@/lib/seo";
import { AssignmentSubmitForm } from "@/components/assignment-submit-form";
import { MAX_ANSWER_CHARS } from "@/lib/assignments";

export const dynamic = "force-dynamic";
export const metadata: Metadata = createSeoMetadata({ title: "تسليم الواجب", description: "تسليم إجابة نصية لواجب منشور في دورة مسجل بها الطالب.", path: "/courses/:slug/assignments/:id", index: false, follow: false });

type Props = { params: Promise<{ slug: string; assignmentId: string }>; searchParams: Promise<{ status?: string }> };
type Submission = { id: string; attempt_number: number; status: string; grade: number | null; feedback: string; submitted_at: string; graded_at: string | null };

function formatDate(value: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("ar", { dateStyle: "medium", timeStyle: "short" });
}

const statusCopy: Record<string, string> = {
  submitted: "تم تسليم إجابتك بنجاح. ستظهر الدرجة هنا بعد تصحيح المدرّس.",
  "invalid-answer": `الإجابة غير صالحة — يجب أن تكون بين حرف واحد و${MAX_ANSWER_CHARS.toLocaleString("ar")} حرفًا.`,
  unavailable: "هذا الواجب غير متاح حاليًا — قد يكون مسودة أو مؤرشفًا، أو أن الدورة غير منشورة.",
  "enrollment-required": "يجب أن تكون مسجلًا في الدورة (تسجيل نشط أو مكتمل) لتسليم الواجب.",
  "deadline-passed": "انتهى موعد تسليم هذا الواجب.",
  "resubmission-not-allowed": "لقد سلّمت هذا الواجب بالفعل، وإعادة التسليم غير مسموحة له.",
  "rpc-missing": "تسليم الواجبات غير مفعّل بعد في قاعدة البيانات — دالة التسليم لم تُطبَّق بعد. تواصل مع إدارة المنصة.",
  "submit-error": "تعذّر تسليم الإجابة. حاول مرة أخرى."
};

export default async function StudentAssignmentPage({ params, searchParams }: Props) {
  const user = await requireUser();
  if (!user.roles.includes("student")) redirect("/dashboard");
  const { slug, assignmentId } = await params;
  const query = await searchParams;
  const supabase = await createClient();
  const ar = user.preferredLanguage !== "en";

  const { data: course } = await supabase.from("courses").select("id,title_ar,title_en,slug").eq("slug", slug).eq("status", "published").maybeSingle();
  if (!course) redirect("/dashboard");
  // assignments_public_read only exposes published assignments of published
  // courses, so a draft/archived assignment is honestly "not found" here.
  const { data: assignment } = await supabase
    .from("assignments")
    .select("id,course_id,title_ar,title_en,instructions_ar,instructions_en,due_at,allow_resubmission,status")
    .eq("id", assignmentId)
    .eq("course_id", course.id)
    .eq("status", "published")
    .maybeSingle();
  if (!assignment) redirect(`/courses/${slug}`);

  const { data: submissions } = await supabase
    .from("assignment_submissions")
    .select("id,attempt_number,status,grade,feedback,submitted_at,graded_at")
    .eq("assignment_id", assignment.id)
    .eq("student_id", user.id)
    .order("attempt_number", { ascending: false })
    .limit(50);
  const mySubmissions = (submissions ?? []) as Submission[];
  // The submit RPC is the enforcer of deadline and resubmission rules;
  // the form only explains upfront why submission is unavailable.
  const alreadySubmitted = mySubmissions.length > 0;

  return (
    <main className="section" dir={ar ? "rtl" : "ltr"}>
      <div className="container">
        <Link href={`/courses/${slug}`} className="instructor-back">← {ar ? "العودة إلى الدورة" : "Back to course"}</Link>
        <header className="page-heading">
          <span className="eyebrow"><span className="eyebrow-dot" />ASSIGNMENT · {ar ? "واجب" : "Assignment"}</span>
          <h1>{ar ? assignment.title_ar : assignment.title_en}</h1>
          <p>{ar ? assignment.instructions_ar || "لا توجد تعليمات إضافية لهذا الواجب." : assignment.instructions_en || "No extra instructions for this assignment."}</p>
          <p dir="ltr">{ar ? assignment.instructions_en : assignment.instructions_ar}</p>
        </header>

        {query.status && <div className="builder-notice" role="status">{statusCopy[query.status] ?? "تعذّر تنفيذ العملية."}</div>}

        <section className="detail-card">
          <h2>{ar ? "تفاصيل الواجب" : "Assignment details"}</h2>
          <p>{ar ? "الدورة" : "Course"}: {ar ? course.title_ar : course.title_en}</p>
          <p>{ar ? "موعد التسليم" : "Due"}: {assignment.due_at ? formatDate(assignment.due_at as string) : ar ? "بدون موعد نهائي" : "No deadline"}</p>
          <p>{ar ? "إعادة التسليم" : "Resubmission"}: {assignment.allow_resubmission ? (ar ? "مسموحة" : "Allowed") : (ar ? "غير مسموحة" : "Not allowed")}</p>
          <p>{ar ? "نوع الإجابة" : "Answer type"}: {ar ? "نص فقط — لا يوجد رفع ملفات للواجبات" : "Text only — no file upload for assignments"}</p>
        </section>

        {mySubmissions.length > 0 && (
          <section className="detail-card" aria-label={ar ? "تسليماتك السابقة" : "Your submissions"}>
            <h2>{ar ? "تسليماتك" : "Your submissions"}</h2>
            {mySubmissions.map((row) => (
              <article key={row.id}>
                <p>
                  <strong>{ar ? `المحاولة ${row.attempt_number}` : `Attempt ${row.attempt_number}`}</strong>
                  {" · "}{row.status === "graded" ? (ar ? "تم التصحيح" : "Graded") : row.status === "returned" ? (ar ? "أُعيد إليك" : "Returned") : (ar ? "مُسلَّمة — بانتظار التصحيح" : "Submitted — awaiting grading")}
                  {" · "}{ar ? "سُلّمت" : "Submitted"} {formatDate(row.submitted_at)}
                </p>
                {row.status === "graded" && (
                  <p>{ar ? `الدرجة: ${row.grade ?? "—"}` : `Grade: ${row.grade ?? "—"}`}{row.graded_at ? ` · ${ar ? "صُححت" : "Graded"} ${formatDate(row.graded_at)}` : ""}</p>
                )}
                {row.feedback ? <p>{ar ? "ملاحظات المدرّس: " : "Teacher feedback: "}{row.feedback}</p> : null}
              </article>
            ))}
          </section>
        )}

        <section className="detail-card" aria-label={ar ? "تسليم الإجابة" : "Submit your answer"}>
          <h2>{alreadySubmitted && assignment.allow_resubmission ? (ar ? "إعادة التسليم" : "Resubmit") : ar ? "تسليم الإجابة" : "Submit your answer"}</h2>
          <AssignmentSubmitForm slug={slug} assignmentId={assignment.id} dueAt={assignment.due_at} alreadySubmitted={alreadySubmitted} allowResubmission={Boolean(assignment.allow_resubmission)} />
        </section>
      </div>
    </main>
  );
}
