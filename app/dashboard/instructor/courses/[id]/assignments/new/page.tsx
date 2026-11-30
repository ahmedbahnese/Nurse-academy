import type { Metadata } from "next";
import Link from "next/link";
import { requireCourseManager } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createSeoMetadata } from "@/lib/seo";
import { AssignmentForm } from "@/components/assignment-form";
import { createAssignmentAction } from "@/app/dashboard/instructor/assignments/actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = createSeoMetadata({
  title: "إنشاء واجب جديد",
  description: "إنشاء واجب نصي جديد لدورة — العنوانان مطلوبان، وموعد التسليم اختياري.",
  path: "/dashboard/instructor/courses/:id/assignments/new",
  index: false,
  follow: false
});

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ status?: string }> };

const statusCopy: Record<string, string> = {
  invalid: "البيانات غير مكتملة أو غير صالحة — العنوانان بالعربية والإنجليزية مطلوبان (حتى 300 حرف لكل منهما)، والتعليمات حتى 10000 حرف، والدرجة القصوى يجب أن تكون رقمًا أكبر من صفر، وموعد التسليم — إن حُدّد — يجب أن يكون في المستقبل.",
  "permission-not-active": "صلاحية إنشاء الواجبات غير مفعّلة بعد في قاعدة البيانات — سياسة assignments_manager_manage لا تسمح لحسابك بإنشاء واجب في هذه الدورة. تواصل مع إدارة المنصة.",
  "save-error": "تعذّر حفظ الواجب. تحقق من البيانات أو أعد المحاولة."
};

export default async function NewAssignmentPage({ params, searchParams }: Props) {
  const user = await requireCourseManager();
  const { id } = await params;
  const query = await searchParams;
  const supabase = await createClient();
  const { data: course } = await supabase.from("courses").select("id,title_ar,title_en").eq("id", id).maybeSingle();
  if (!course) {
    return (
      <main className="section">
        <div className="container platform-state platform-state-error">
          <h1>الدورة غير موجودة</h1>
        </div>
      </main>
    );
  }
  const dir = user.preferredLanguage === "en" ? "ltr" : "rtl";
  return (
    <main className="section" dir={dir}>
      <div className="container">
        <Link href={`/dashboard/instructor/courses/${id}/assignments`} className="instructor-back">
          ← العودة إلى الواجبات والتصحيح
        </Link>
        <header className="page-heading">
          <span className="eyebrow">
            <span className="eyebrow-dot" />
            ASSIGNMENTS · CREATE
          </span>
          <h1>إنشاء واجب جديد</h1>
          <p>
            {course.title_ar} · الواجب نصي فقط — يسلّم الطالب إجابة مكتوبة (حتى 20000 حرف). يبقى الواجب مسودة لا يراها الطلاب حتى
            تختار «منشور».
          </p>
        </header>
        {query.status && <div className="builder-notice" role="status">{statusCopy[query.status] ?? "تعذّر تنفيذ العملية."}</div>}
        <AssignmentForm
          mode="create"
          action={createAssignmentAction}
          courseId={id}
          dir={dir}
          submitLabel="إنشاء الواجب"
          initial={{
            title_ar: "",
            title_en: "",
            instructions_ar: "",
            instructions_en: "",
            due_at: null,
            allow_resubmission: false,
            max_score: 100,
            status: "draft"
          }}
        />
      </div>
    </main>
  );
}
