"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireCourseManager, requireUser } from "@/lib/auth";
import { notifyUser } from "@/lib/notifications";
import { createClient } from "@/lib/supabase/server";

function text(formData: FormData, key: string, max = 5000) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}
function uuid(value: string) { return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value); }
function back(courseId: string, status: string): never { redirect(`/dashboard/instructor/courses/${courseId}/exams?status=${status}`); }

export async function createExamAction(formData: FormData) {
  const user = await requireCourseManager();
  const courseId = text(formData, "course_id", 80);
  if (!uuid(courseId)) back(courseId, "invalid");
  const supabase = await createClient();
  const { data: course } = await supabase.from("courses").select("id").eq("id", courseId).maybeSingle();
  if (!course) back(courseId, "forbidden");
  const { error } = await supabase.from("exams").insert({
    course_id: courseId,
    title_ar: text(formData, "title_ar", 160),
    title_en: text(formData, "title_en", 160),
    instructions_ar: text(formData, "instructions_ar"),
    instructions_en: text(formData, "instructions_en"),
    duration_minutes: Number(text(formData, "duration_minutes", 8)) || null,
    pass_percent: Math.min(100, Math.max(0, Number(text(formData, "pass_percent", 8)) || 60)),
    max_attempts: Math.max(1, Number(text(formData, "max_attempts", 8)) || 1),
    status: "draft",
    created_by: user.id
  });
  if (error) back(courseId, "save-error");
  revalidatePath(`/dashboard/instructor/courses/${courseId}/exams`);
  back(courseId, "exam-saved");
}

export async function updateExamStatusAction(formData: FormData) {
  await requireCourseManager();
  const courseId = text(formData, "course_id", 80);
  const examId = text(formData, "exam_id", 80);
  const status = text(formData, "status", 20);
  if (!uuid(courseId) || !uuid(examId) || !["draft", "published", "archived"].includes(status)) back(courseId, "invalid");
  const supabase = await createClient();
  if (status === "published") {
    const { data: examQuestions } = await supabase.from("exam_questions").select("question_type").eq("exam_id", examId).limit(1000);
    // Exams may contain essay questions now that manual grading exists
    // (grade_essay_answer, staged migration 20261130030000_grade_essay):
    // essay answers are graded by a teacher after submission. The only
    // remaining publish requirement is at least one question.
    if (!examQuestions?.length) back(courseId, "publish-incomplete");
  }
  const { error } = await supabase.from("exams").update({ status }).eq("id", examId).eq("course_id", courseId);
  if (error) back(courseId, "save-error");
  revalidatePath(`/dashboard/instructor/courses/${courseId}/exams`);
  back(courseId, "exam-updated");
}

export async function createQuestionAction(formData: FormData) {
  await requireCourseManager();
  const courseId = text(formData, "course_id", 80);
  const examId = text(formData, "exam_id", 80);
  const questionType = text(formData, "question_type", 30);
  const answer = text(formData, "answer", 200);
  const answers = formData.getAll("answers").filter((item): item is string => typeof item === "string").slice(0, 20);
  const options = formData.getAll("options").filter((item): item is string => typeof item === "string" && Boolean(item.trim())).slice(0, 20).map((value) => value.trim().slice(0, 200));
  if (!uuid(courseId) || !uuid(examId) || !["mcq", "true_false", "multiple_choice", "essay"].includes(questionType)) back(courseId, "invalid");
  const supabase = await createClient();
  const { data: last } = await supabase.from("exam_questions").select("position").eq("exam_id", examId).order("position", { ascending: false }).limit(1).maybeSingle();
  const answerKey = questionType === "multiple_choice" ? { answers: [...new Set(answers)].sort() } : { answer };
  const { error } = await supabase.from("exam_questions").insert({ exam_id: examId, question_type: questionType, prompt_ar: text(formData, "prompt_ar"), prompt_en: text(formData, "prompt_en"), points: Math.max(0.1, Number(text(formData, "points", 8)) || 1), position: (last?.position ?? -1) + 1, options, answer_key: answerKey });
  if (error) back(courseId, "question-error");
  revalidatePath(`/dashboard/instructor/courses/${courseId}/exams`);
  back(courseId, "question-saved");
}

export async function startExamAction(formData: FormData) {
  const user = await requireUser();
  if (!user.roles.includes("student")) redirect("/dashboard?error=unauthorized");
  const examId = text(formData, "exam_id", 80);
  const slug = text(formData, "slug", 160);
  if (!uuid(examId) || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) redirect("/dashboard?status=invalid");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("start_exam", { p_exam_id: examId });
  const attempt = Array.isArray(data) ? data[0] : data;
  if (error || !attempt?.attempt_id) redirect(`/courses/${slug}?status=exam-unavailable`);
  redirect(`/courses/${slug}/exams/${examId}?attempt=${attempt.attempt_id}`);
}

export async function submitExamAction(formData: FormData) {
  const user = await requireUser();
  if (!user.roles.includes("student")) redirect("/dashboard?error=unauthorized");
  const attemptId = text(formData, "attempt_id", 80);
  const slug = text(formData, "slug", 160);
  const examId = text(formData, "exam_id", 80);
  if (!uuid(attemptId) || !uuid(examId)) redirect("/dashboard?status=invalid");
  const answers: Record<string, { answer?: string; answers?: string[] }> = {};
  for (const [key, value] of formData.entries()) {
    if (!key.startsWith("answer_") || typeof value !== "string") continue;
    const questionId = key.slice(7);
    if (key.startsWith("answer_multi_")) {
      const cleanId = key.slice("answer_multi_".length);
      answers[cleanId] = { answers: [...(answers[cleanId]?.answers ?? []), value.slice(0, 500)] };
    } else answers[questionId] = { answer: value.slice(0, 500) };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("submit_exam_attempt", { p_attempt_id: attemptId, p_answers: answers });
  const result = Array.isArray(data) ? data[0] : data;
  if (error || !result) redirect(`/courses/${slug}/exams/${examId}?attempt=${attemptId}&status=submit-error`);
  // Exam graded. The RPC auto-issues a certificate on pass when all
  // lessons are complete (submit_exam_attempt, 20261126080000) and
  // returns its id as certificate_id — confirmed in code, so the
  // certificate notification below fires only on a real auto-issue.
  // The student notifies themselves, which notify_user() always allows;
  // notifyUser() never throws, so a missing RPC live can never block
  // the result redirect.
  const { data: exam } = await supabase.from("exams").select("title_ar,title_en,course_id").eq("id", examId).maybeSingle();
  const examTitleAr = (exam?.title_ar as string) || "";
  const examTitleEn = (exam?.title_en as string) || "";
  let courseTitleAr = "";
  let courseTitleEn = "";
  if (exam?.course_id) {
    const { data: course } = await supabase.from("courses").select("title_ar,title_en").eq("id", exam.course_id as string).maybeSingle();
    if (course) {
      courseTitleAr = course.title_ar as string;
      courseTitleEn = course.title_en as string;
    }
  }
  const scoreText = typeof result.score_percent === "number" ? `${result.score_percent}%` : null;
  if (result.passed) {
    await notifyUser(supabase, {
      userId: user.id,
      titleAr: "مبروك! اجتزت الامتحان",
      titleEn: "Congratulations! You passed the exam",
      bodyAr: `اجتزت امتحان «${examTitleAr}»${courseTitleAr ? ` في دورة «${courseTitleAr}»` : ""}${scoreText ? ` بنتيجة ${scoreText}` : ""}.`,
      bodyEn: `You passed "${examTitleEn}"${courseTitleEn ? ` in "${courseTitleEn}"` : ""}${scoreText ? ` with ${scoreText}` : ""}.`
    });
  } else {
    await notifyUser(supabase, {
      userId: user.id,
      titleAr: "تم إعلان نتيجة امتحانك",
      titleEn: "Your exam result is ready",
      bodyAr: `تم تصحيح امتحان «${examTitleAr}»${courseTitleAr ? ` في دورة «${courseTitleAr}»` : ""}${scoreText ? ` — نتيجتك ${scoreText} ولم يتم تحقيق درجة النجاح هذه المرة` : " — ولم يتم تحقيق درجة النجاح هذه المرة"}. يمكنك إعادة المحاولة حسب المحاولات المتاحة.`,
      bodyEn: `Your "${examTitleEn}" exam${courseTitleEn ? ` in "${courseTitleEn}"` : ""} has been graded${scoreText ? ` — you scored ${scoreText} and did not reach the passing grade this time` : " — you did not reach the passing grade this time"}. You may retry within your remaining attempts.`
    });
  }
  if (result.certificate_id) {
    await notifyUser(supabase, {
      userId: user.id,
      titleAr: "تم إصدار شهادتك",
      titleEn: "Your certificate has been issued",
      bodyAr: `تم إصدار شهادة إتمام دورة «${courseTitleAr || examTitleAr}». يمكنك عرضها وتحميلها من لوحة حسابك.`,
      bodyEn: `Your completion certificate for "${courseTitleEn || examTitleEn}" has been issued. You can view and download it from your dashboard.`
    });
  }
  revalidatePath("/dashboard");
  revalidatePath(`/courses/${slug}`);
  redirect(`/courses/${slug}/exams/${examId}?status=${result.passed ? "passed" : "graded"}${result.certificate_id ? `&certificate=${result.certificate_id}` : ""}`);
}
