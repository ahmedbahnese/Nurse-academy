import type { Metadata } from "next";
import Link from "next/link";
import { requireCourseManager } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { AssignmentGradingList, type AssignmentSubmissionRow } from "@/components/assignment-grading-list";
import { createSeoMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = createSeoMetadata({ title: "تصحيح الواجبات", description: "قائمة تسليمات الواجبات النصية لدورة وتصحيحها بصلاحيات خادمية.", path: "/dashboard/instructor/courses/:id/assignments", index: false, follow: false });

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ status?: string }> };

const statusCopy: Record<string, string> = {
  "assignment-created": "تم إنشاء الواجب. يبقى مسودة لا يراها الطلاب حتى يُنشر.",
  "assignment-updated": "تم حفظ تعديلات الواجب.",
  graded: "تم حفظ الدرجة. إن كان نظام الإشعارات مفعّلًا أُرسلت ملاحظة للطالب؛ وإلا تظهر الدرجة للطالب في صفحة الواجب.",
  returned: "تمت إعادة التسليم إلى الطالب للمراجعة. إن كان نظام الإشعارات مفعّلًا أُرسلت له ملاحظة بذلك.",
  "invalid-grade": "الدرجة غير صالحة — يجب أن تكون رقمًا بين 0 والدرجة القصوى للواجب.",
  "grade-too-high": "الدرجة تتجاوز الدرجة القصوى للواجب.",
  "invalid-feedback": "الملاحظة طويلة جدًا — حتى 5000 حرف.",
  invalid: "بيانات غير صالحة — تحقق من المُدخلات وأعد المحاولة.",
  forbidden: "ليست لديك صلاحية تصحيح واجبات هذه الدورة.",
  "permission-not-active": "صلاحية إدارة الواجبات غير مفعّلة بعد في قاعدة البيانات — تحقق من سياسة assignments_manager_manage لهذه الدورة.",
  "not-found": "تعذّر العثور على التسليم أو الواجب.",
  "rpc-missing": "التصحيح / الإرجاع غير مفعّل بعد في قاعدة البيانات — دالتا grade_assignment_submission و return_assignment_submission من الترحيلين 20261130010000 و 20261130070000 لم تُطبَّقا بعد. القائمة أدناه للعرض فقط حتى يُطبَّق الترحيلان.",
  "grade-error": "تعذّر حفظ الدرجة. حاول مرة أخرى."
};

export default async function AssignmentGradingPage({ params, searchParams }: Props) {
  const user = await requireCourseManager();
  const { id } = await params;
  const query = await searchParams;
  const supabase = await createClient();
  const { data: course } = await supabase.from("courses").select("id,title_ar,title_en").eq("id", id).maybeSingle();
  if (!course) return <main className="section"><div className="container platform-state platform-state-error"><h1>الدورة غير موجودة</h1></div></main>;
  const dir = user.preferredLanguage === "en" ? "ltr" : "rtl";

  // Assignments of this course (manager policy: assignments_manager_manage).
  // Created and edited from the UI via app/dashboard/instructor/assignments/actions.ts.
  const { data: assignments, error: assignmentError } = await supabase
    .from("assignments")
    .select("id,title_ar,title_en,status,max_score")
    .eq("course_id", id)
    .order("created_at", { ascending: false })
    .limit(200);
  const assignmentRows = (assignments ?? []) as { id: string; title_ar: string; title_en: string; status: string; max_score: number | null }[];
  const assignmentById = new Map(assignmentRows.map((row) => [row.id, row]));
  const assignmentIds = assignmentRows.map((row) => row.id);

  // Submissions for those assignments (submissions_manager_read policy).
  // Student names/emails come from profiles in a second query: the FK
  // name is not relied on, and no profile data is shown for students
  // outside this teacher's courses.
  const { data: submissionRows, error: submissionError } = assignmentIds.length
    ? await supabase
        .from("assignment_submissions")
        .select("id,assignment_id,student_id,attempt_number,text_answer,status,grade,feedback,submitted_at,graded_at")
        .in("assignment_id", assignmentIds)
        .order("submitted_at", { ascending: false })
        .limit(2000)
    : { data: [] as never[], error: null };
  const rawSubmissions = (submissionRows ?? []) as Record<string, unknown>[];
  const studentIds = [...new Set(rawSubmissions.map((row) => String(row.student_id ?? "")).filter(Boolean))];
  const { data: profileRows } = studentIds.length
    ? await supabase.from("profiles").select("id,display_name,email").in("id", studentIds).limit(2000)
    : { data: [] as never[] };
  const profileById = new Map(
    ((profileRows ?? []) as { id: string; display_name: string | null; email: string | null }[]).map((row) => [row.id, row])
  );

  const items: AssignmentSubmissionRow[] = rawSubmissions.map((row) => {
    const assignment = assignmentById.get(String(row.assignment_id ?? ""));
    const profile = profileById.get(String(row.student_id ?? ""));
    return {
      submission_id: String(row.id ?? ""),
      assignment_id: String(row.assignment_id ?? ""),
      assignment_title_ar: assignment?.title_ar ?? "",
      assignment_title_en: assignment?.title_en ?? "",
      max_score: typeof assignment?.max_score === "number" ? assignment.max_score : null,
      student_id: String(row.student_id ?? ""),
      student_name: profile?.display_name ?? "",
      student_email: profile?.email ?? null,
      attempt_number: typeof row.attempt_number === "number" ? row.attempt_number : 0,
      text_answer: typeof row.text_answer === "string" ? row.text_answer : "",
      status: typeof row.status === "string" ? row.status : "submitted",
      grade: typeof row.grade === "number" ? row.grade : null,
      feedback: typeof row.feedback === "string" ? row.feedback : "",
      submitted_at: typeof row.submitted_at === "string" ? row.submitted_at : null,
      graded_at: typeof row.graded_at === "string" ? row.graded_at : null
    };
  });

  const loadError = Boolean(assignmentError || submissionError);

  return (
    <main className="section exam-builder-page" dir={dir}>
      <div className="container">
        <Link href={`/dashboard/instructor/courses/${id}`} className="instructor-back">← العودة إلى منشئ الدورة</Link>
        <header className="page-heading">
          <span className="eyebrow"><span className="eyebrow-dot" />ASSIGNMENT GRADING · MANUAL</span>
          <h1>تصحيح الواجبات</h1>
          <p>{course.title_ar} · تسليمات الواجبات النصية تُصحَّح يدويًا بعد تسليم الطالب. الدرجة تُحفظ عبر دالة خادمية، ولا يمكن لأي طالب تعديل درجته بنفسه.</p>
        </header>
        {query.status && <div className="builder-notice" role="status">{statusCopy[query.status] ?? "تعذّر تنفيذ العملية."}</div>}
        <p>
          <Link href={`/dashboard/instructor/courses/${id}/assignments/new`} className="button button-primary">
            إنشاء واجب جديد
          </Link>
        </p>
        {assignmentRows.length > 0 ? (
          <section className="detail-card" aria-label="واجبات الدورة">
            <h2>واجبات الدورة ({assignmentRows.length})</h2>
            <ul>
              {assignmentRows.map((row) => (
                <li key={row.id}>
                  {row.title_ar} · {row.status} · الدرجة القصوى: {typeof row.max_score === "number" ? row.max_score : 100} ·{" "}
                  <Link href={`/dashboard/instructor/courses/${id}/assignments/${row.id}/edit`}>تعديل</Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {loadError ? (
          <div className="platform-state platform-state-error">
            <h2>تعذّر تحميل تسليمات الواجبات</h2>
            <p>حدث خطأ أثناء قراءة الواجبات أو تسليماتها. أعد تحميل الصفحة، وإن تكرر الخطأ تواصل مع إدارة المنصة.</p>
          </div>
        ) : assignmentRows.length === 0 ? (
          <div className="platform-state">
            <h2>لا توجد واجبات في هذه الدورة بعد</h2>
            <p>أنشئ أول واجب من زر «إنشاء واجب جديد» أعلاه؛ عندها ستظهر تسليمات الطلاب هنا لتصحيحها أو إرجاعها.</p>
          </div>
        ) : (
          <AssignmentGradingList items={items} courseId={id} dir={dir} />
        )}
      </div>
    </main>
  );
}
