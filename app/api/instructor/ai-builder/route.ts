import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { parsePastedQuestions } from "@/lib/exam-paste";
import {
  askNurseAi,
  cairoDayStartIso,
  getNurseAiConfig,
  isNurseAiEnabled,
  type NurseAiTurn,
} from "@/lib/nurse-ai";
import { resolveUniqueSlug, slugifyTitle } from "@/lib/quick-course";
import { createClient } from "@/lib/supabase/server";
import {
  actionNeedsConfirmation,
  cleanText,
  draftPreviewPath,
  examPreviewPath,
  isTeacherAiAction,
  isUuid,
  lessonPreviewPath,
  publishBlockers,
  teacherAiInstruction,
  toExamQuestionRows,
} from "@/lib/teacher-ai";
import { autoFillBilingual } from "@/lib/translate";
import { parseVideoUrl } from "@/lib/video";

export const dynamic = "force-dynamic";

/**
 * POST /api/instructor/ai-builder — Teacher AI course builder (Batch 37).
 *
 * Teacher/admin only. Every write action requires confirm === true
 * (explicit teacher tap in the chat UI); chat text alone never writes.
 * Ownership: a teacher acts only on courses they created
 * (created_by = self); admin unchanged. RLS remains the backstop.
 *
 * Actions:
 *   chat          AI suggestion via the Batch 33 free provider layer,
 *                 same daily quota (counted from ai_messages). No keys
 *                 -> 503 honest disconnected; manual actions still work.
 *   create_course draft course (title AR/EN, description) owned by teacher.
 *   add_lesson    section (created if needed) + draft lesson; video file
 *                 upload then uses the existing direct signed-upload flow
 *                 (MultiFileResourceUpload) in the chat UI.
 *   add_exam      exam draft + questions parsed from teacher paste
 *                 (`*` = correct, never invented), attached to lesson.
 *   publish       own course only, Batch 33 completeness gate; complete
 *                 draft lessons/exams flip to published, then course.
 *   list_courses  teacher's own courses for the chat picker.
 */

type Supabase = Awaited<ReturnType<typeof createClient>>;

async function ownCourse(supabase: Supabase, userId: string, isAdmin: boolean, courseId: string) {
  const { data } = await supabase
    .from("courses")
    .select("id,title_ar,title_en,slug,status,created_by")
    .eq("id", courseId)
    .maybeSingle();
  if (!data) return null;
  if (!isAdmin && data.created_by !== userId) return null;
  return data;
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  const isAdmin = user.roles.includes("admin");
  if (!isAdmin && !user.roles.includes("teacher")) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  const action = body.action;
  if (!isTeacherAiAction(action)) return NextResponse.json({ error: "invalid" }, { status: 400 });
  if (actionNeedsConfirmation(action) && body.confirm !== true) {
    return NextResponse.json({ error: "confirmation-required" }, { status: 400 });
  }

  const supabase = await createClient();

  if (action === "list_courses") {
    const query = supabase
      .from("courses")
      .select("id,title_ar,title_en,slug,status")
      .order("updated_at", { ascending: false })
      .limit(100);
    const { data } = isAdmin ? await query : await query.eq("created_by", user.id);
    return NextResponse.json({ courses: data ?? [] });
  }

  if (action === "chat") {
    const message = cleanText(body.message, 2000);
    if (!message) return NextResponse.json({ error: "invalid" }, { status: 400 });
    if (!isNurseAiEnabled()) return NextResponse.json({ error: "not-configured" }, { status: 503 });
    const config = getNurseAiConfig();
    const { data: conversations } = await supabase
      .from("ai_conversations")
      .select("id")
      .eq("user_id", user.id)
      .limit(500);
    const ids = (conversations ?? []).map((row) => row.id);
    if (ids.length) {
      const { count } = await supabase
        .from("ai_messages")
        .select("id", { count: "exact", head: true })
        .in("conversation_id", ids)
        .eq("role", "assistant")
        .gte("created_at", cairoDayStartIso());
      if ((count ?? 0) >= config.dailyLimit) {
        return NextResponse.json({ error: "quota" }, { status: 429 });
      }
    }
    const history: NurseAiTurn[] = (Array.isArray(body.history) ? body.history : [])
      .filter(
        (turn): turn is NurseAiTurn =>
          Boolean(turn) &&
          typeof turn === "object" &&
          ((turn as NurseAiTurn).role === "user" || (turn as NurseAiTurn).role === "assistant") &&
          typeof (turn as NurseAiTurn).content === "string"
      )
      .slice(-6)
      .map((turn) => ({ role: turn.role, content: turn.content.slice(0, 2000) }));
    let answer;
    try {
      answer = await askNurseAi(history, teacherAiInstruction(message));
    } catch {
      return NextResponse.json({ error: "provider-failed" }, { status: 502 });
    }
    const { data: conversation } = await supabase
      .from("ai_conversations")
      .insert({ user_id: user.id, title: `Teacher AI: ${message.slice(0, 70)}`, provider: answer.provider })
      .select("id")
      .single();
    if (conversation) {
      await supabase.from("ai_messages").insert([
        { conversation_id: conversation.id, role: "user", content: message },
        { conversation_id: conversation.id, role: "assistant", content: answer.text },
      ]);
    }
    return NextResponse.json({ text: answer.text, provider: answer.provider });
  }

  if (action === "create_course") {
    const titleAr = cleanText(body.title_ar, 160);
    if (!titleAr && !cleanText(body.title_en, 160)) {
      return NextResponse.json({ error: "invalid" }, { status: 400 });
    }
    const [title, description] = await Promise.all([
      autoFillBilingual(titleAr, cleanText(body.title_en, 160)),
      autoFillBilingual(cleanText(body.description_ar, 5000), cleanText(body.description_en, 5000)),
    ]);
    const { data: existing } = await supabase.from("courses").select("slug").limit(5000);
    const taken = new Set((existing ?? []).map((row) => row.slug as string));
    const slug = resolveUniqueSlug(
      slugifyTitle(title.en) || slugifyTitle(title.ar) || `course-${Date.now().toString(36)}`,
      taken
    );
    const { data: course, error } = await supabase
      .from("courses")
      .insert({
        title_ar: title.ar,
        title_en: title.en,
        slug,
        description_ar: description.ar,
        description_en: description.en,
        category_ar: "التمريض",
        category_en: "Nursing",
        level_ar: "",
        level_en: "",
        status: "draft",
        created_by: user.id,
      })
      .select("id,title_ar,title_en,slug,status")
      .single();
    if (error || !course) {
      return NextResponse.json(
        { error: error?.code === "42501" ? "course-create-unavailable" : "course-error" },
        { status: 502 }
      );
    }
    await supabase
      .from("course_teachers")
      .insert({ course_id: course.id, teacher_id: user.id, assigned_by: user.id });
    revalidatePath("/dashboard/instructor");
    return NextResponse.json({ course, preview_path: draftPreviewPath(course.id) });
  }

  // Remaining actions act on an existing own course.
  const courseId = body.course_id;
  if (!isUuid(courseId)) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const course = await ownCourse(supabase, user.id, isAdmin, courseId);
  if (!course) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  if (action === "add_lesson") {
    const titleAr = cleanText(body.title_ar, 160);
    if (!titleAr && !cleanText(body.title_en, 160)) {
      return NextResponse.json({ error: "invalid" }, { status: 400 });
    }
    const videoUrlRaw = cleanText(body.video_url, 2000);
    if (videoUrlRaw) {
      const parsed = parseVideoUrl(videoUrlRaw);
      if (!parsed || parsed.kind === "invalid") {
        return NextResponse.json({ error: "video-invalid" }, { status: 400 });
      }
    }
    const [title, content] = await Promise.all([
      autoFillBilingual(titleAr, cleanText(body.title_en, 160)),
      autoFillBilingual(cleanText(body.content_ar, 20000), cleanText(body.content_en, 20000)),
    ]);
    // First section of the course, created on first lesson.
    let { data: section } = await supabase
      .from("course_sections")
      .select("id")
      .eq("course_id", courseId)
      .order("position", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (!section) {
      const created = await supabase
        .from("course_sections")
        .insert({ course_id: courseId, position: 0, title_ar: title.ar, title_en: title.en })
        .select("id")
        .single();
      if (created.error || !created.data) {
        return NextResponse.json({ error: "section-error" }, { status: 502 });
      }
      section = created.data;
    }
    const { data: last } = await supabase
      .from("course_lessons")
      .select("position")
      .eq("section_id", section.id)
      .order("position", { ascending: false })
      .limit(1)
      .maybeSingle();
    const position = (last?.position ?? -1) + 1;
    const { data: lesson, error } = await supabase
      .from("course_lessons")
      .insert({
        section_id: section.id,
        position,
        slug: `lesson-${position + 1}-${Date.now().toString(36)}`,
        title_ar: title.ar,
        title_en: title.en,
        summary_ar: title.ar,
        summary_en: title.en,
        content_ar: content.ar,
        content_en: content.en,
        lesson_type: "video",
        status: "draft",
        duration_minutes: null,
        video_url: videoUrlRaw || null,
        video_allow_external: false,
        checklist: [],
      })
      .select("id,title_ar,title_en,status")
      .single();
    if (error || !lesson) return NextResponse.json({ error: "lesson-error" }, { status: 502 });
    revalidatePath(draftPreviewPath(courseId));
    return NextResponse.json({
      lesson,
      preview_path: lessonPreviewPath(courseId, lesson.id),
      course_preview_path: draftPreviewPath(courseId),
    });
  }

  if (action === "add_exam") {
    const lessonId = body.lesson_id;
    if (lessonId !== undefined && lessonId !== null && lessonId !== "" && !isUuid(lessonId)) {
      return NextResponse.json({ error: "invalid" }, { status: 400 });
    }
    const parsed = parsePastedQuestions(cleanText(body.questions, 100000));
    if (parsed.errors.length || !parsed.questions.length) {
      return NextResponse.json(
        { error: "questions-invalid", details: parsed.errors },
        { status: 400 }
      );
    }
    if (lessonId) {
      const { data: lesson } = await supabase
        .from("course_lessons")
        .select("id,section_id")
        .eq("id", lessonId)
        .maybeSingle();
      const { data: section } = lesson
        ? await supabase
            .from("course_sections")
            .select("id")
            .eq("id", lesson.section_id)
            .eq("course_id", courseId)
            .maybeSingle()
        : { data: null };
      if (!section) return NextResponse.json({ error: "forbidden" }, { status: 403 });
    }
    const examTitle = await autoFillBilingual(
      cleanText(body.title_ar, 160) || "امتحان الدرس",
      cleanText(body.title_en, 160)
    );
    const { data: exam, error: examError } = await supabase
      .from("exams")
      .insert({
        course_id: courseId,
        lesson_id: lessonId || null,
        title_ar: examTitle.ar,
        title_en: examTitle.en,
        instructions_ar: "",
        instructions_en: "",
        duration_minutes: null,
        pass_percent: 60,
        max_attempts: 1,
        status: "draft",
        created_by: user.id,
      })
      .select("id,title_ar,title_en,status")
      .single();
    if (examError || !exam) return NextResponse.json({ error: "exam-error" }, { status: 502 });
    const filled = await Promise.all(
      parsed.questions.map(async (question) => {
        if (question.prompt_en) return question;
        const result = await autoFillBilingual(question.prompt_ar, "");
        return { ...question, prompt_en: result.en };
      })
    );
    const { error: questionsError } = await supabase
      .from("exam_questions")
      .insert(toExamQuestionRows(exam.id, filled));
    if (questionsError) {
      await supabase.from("exams").delete().eq("id", exam.id);
      return NextResponse.json({ error: "question-error" }, { status: 502 });
    }
    revalidatePath(examPreviewPath(courseId));
    return NextResponse.json({
      exam,
      questions_count: filled.length,
      preview_path: examPreviewPath(courseId),
      course_preview_path: draftPreviewPath(courseId),
    });
  }

  if (action === "publish") {
    const { data: sections } = await supabase
      .from("course_sections")
      .select("id")
      .eq("course_id", courseId)
      .limit(500);
    const sectionIds = (sections ?? []).map((row) => row.id);
    const { data: lessons } = sectionIds.length
      ? await supabase
          .from("course_lessons")
          .select("id,title_ar,title_en,content_ar,content_en,status")
          .in("section_id", sectionIds)
          .limit(2000)
      : { data: [] };
    const blockers = publishBlockers(lessons ?? []);
    if (blockers.length) {
      return NextResponse.json({ error: "publish-incomplete", details: blockers }, { status: 422 });
    }
    // Complete lessons flip to published, then exams with questions,
    // then the course itself — DB trigger re-checks the same gate.
    const draftLessonIds = (lessons ?? []).filter((l) => l.status !== "published").map((l) => l.id);
    if (draftLessonIds.length) {
      const { error } = await supabase
        .from("course_lessons")
        .update({ status: "published" })
        .in("id", draftLessonIds);
      if (error) return NextResponse.json({ error: "publish-error" }, { status: 502 });
    }
    const { data: exams } = await supabase
      .from("exams")
      .select("id,status")
      .eq("course_id", courseId)
      .limit(500);
    for (const exam of exams ?? []) {
      if (exam.status === "published") continue;
      const { count } = await supabase
        .from("exam_questions")
        .select("id", { count: "exact", head: true })
        .eq("exam_id", exam.id);
      if ((count ?? 0) > 0) {
        await supabase.from("exams").update({ status: "published" }).eq("id", exam.id);
      }
    }
    const { error } = await supabase.from("courses").update({ status: "published" }).eq("id", courseId);
    if (error) return NextResponse.json({ error: "publish-error" }, { status: 502 });
    revalidatePath("/dashboard/instructor");
    revalidatePath("/catalog");
    revalidatePath(`/courses/${course.slug}`);
    return NextResponse.json({
      published: true,
      preview_path: draftPreviewPath(courseId),
      public_path: `/courses/${course.slug}`,
    });
  }

  return NextResponse.json({ error: "invalid" }, { status: 400 });
}
