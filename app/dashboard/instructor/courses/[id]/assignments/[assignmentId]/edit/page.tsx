import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireCourseManager } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createSeoMetadata } from "@/lib/seo";
import { AssignmentForm, type AssignmentFormValues } from "@/components/assignment-form";
import { updateAssignmentAction } from "@/app/dashboard/instructor/assignments/actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = createSeoMetadata({
  title: "تعديل واجب",
  description: "تعديل عنوان واجب وتعليماته وموعد تسليمه وحالته.",
  path: "/dashboard/instructor/courses/:id/assignments/:assignmentId/edit",
  index: false,
  follow: false
});

type Props = {
  params: Promise<{ id: string; assignmentId: string }>;
  searchParams: Promise<{ status?: string }>;
};

const statusCopy: Record<string, string> = {
  invalid: "البيانات غير مكتملة أو غير صالحة — العنوانان بالعربية والإنجليزية مطلوبان (حتى 300 حرف لكل منهما)، والتعليمات حتى 10000 حرف، والدرجة القصوى يجب أن تكون رقمًا أكبر من صفر، وموعد التسليم — إن حُدّد — يجب أن يكون في المستقبل.",
  "permission-not-active": "صلاحية تعديل الواجبات غير مفعّلة بعد في قاعدة البيانات — سياسة assignments_manager_manage لا تسمح لحسابك بتعديل واجب في هذه الدورة. تواصل مع إدارة المنصة.",
  "save-error": "تعذّر حفظ التعديلات. تحقق من البيانات أو أعد المحاولة."
};

const VALID_STATUSES = ["draft", "published", "archived"] as const;

export default async function EditAssignmentPage({ params, searchParams }: Props) {
  const user = await requireCourseManager();
  const { id, assignmentId } = await params;
  const query = await searchParams;
  const supabase = await createClient();
  const { data: course } = await supabase.from("courses").select("id,title_ar,title_en").eq("id", id).maybeSingle();
  if (!course) notFound();
  const { data: assignment } = await supabase
    .from("assignments")
    .select("id,course_id,title_ar,title_en,instructions_ar,instructions_en,due_at,allow_resubmission,max_score,status")
    .eq("id", assignmentId)
    .eq("course_id", id)
    .maybeSingle();
  // Missing, or belonging to another course: no existence leak — same 404.
  if (!assignment) notFound();
  const dir = user.preferredLanguage === "en" ? "ltr" : "rtl";
  const initial: AssignmentFormValues = {
    title_ar: typeof assignment.title_ar === "string" ? assignment.title_ar : "",
    title_en: typeof assignment.title_en === "string" ? assignment.title_en : "",
    instructions_ar: typeof assignment.instructions_ar === "string" ? assignment.instructions_ar : "",
    instructions_en: typeof assignment.instructions_en === "string" ? assignment.instructions_en : "",
    due_at: typeof assignment.due_at === "string" ? assignment.due_at : null,
    allow_resubmission: assignment.allow_resubmission === true,
    max_score: typeof assignment.max_score === "number" ? assignment.max_score : 100,
    status: VALID_STATUSES.includes(assignment.status as (typeof VALID_STATUSES)[number])
      ? (assignment.status as (typeof VALID_STATUSES)[number])
      : "draft"
  };
  return (
    <main className="section" dir={dir}>
      <div className="container">
        <Link href={`/dashboard/instructor/courses/${id}/assignments`} className="instructor-back">
          ← العودة إلى الواجبات والتصحيح
        </Link>
        <header className="page-heading">
          <span className="eyebrow">
            <span className="eyebrow-dot" />
            ASSIGNMENTS · EDIT
          </span>
          <h1>تعديل واجب</h1>
          <p>
            {course.title_ar} · تعديل «{assignment.title_ar}». التعديل لا يغيّر تسليمات الطلاب الحالية ولا درجاتها.
          </p>
        </header>
        {query.status && <div className="builder-notice" role="status">{statusCopy[query.status] ?? "تعذّر تنفيذ العملية."}</div>}
        <AssignmentForm
          mode="edit"
          action={updateAssignmentAction}
          courseId={id}
          assignmentId={assignmentId}
          dir={dir}
          submitLabel="حفظ التعديلات"
          initial={initial}
        />
      </div>
    </main>
  );
}
