"use client";

/**
 * Teacher AI course builder chat (Batch 37). One chat panel where the
 * teacher: asks AI for suggestions, creates a draft course, adds a
 * lesson and uploads its video (existing direct signed-upload flow
 * with progress), pastes exam questions (`*` = correct), opens the
 * draft preview link, and publishes — every write behind an explicit
 * confirmation tap. AI suggestions are editable text, never auto-saved.
 */

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import MultiFileResourceUpload from "@/components/multi-file-resource-upload";
import styles from "./teacher-ai-builder.module.css";

type Msg = { role: "user" | "assistant" | "system"; text: string; link?: { href: string; label: string } };
type Course = { id: string; title_ar: string; title_en: string; slug: string; status: string };
type Lesson = { id: string; title_ar: string; title_en: string; status: string };

async function call(body: Record<string, unknown>) {
  const response = await fetch("/api/instructor/ai-builder", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  return { ok: response.ok, status: response.status, data };
}

export function TeacherAiBuilder({ isEnglish, aiEnabled }: { isEnglish: boolean; aiEnabled: boolean }) {
  const t = (ar: string, en: string) => (isEnglish ? en : ar);
  const [messages, setMessages] = useState<Msg[]>([
    {
      role: "system",
      text: t(
        "أهلًا! اكتب اسم الدورة وأنشئها كمسودة، أو اسألني اقتراح عنوان/أسئلة. كل خطوة حفظ أو نشر تحتاج ضغطة تأكيد منك.",
        "Hi! Type a course name to create it as a draft, or ask me to suggest titles/questions. Every save or publish needs your confirmation tap."
      ),
    },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [courses, setCourses] = useState<Course[]>([]);
  const [course, setCourse] = useState<Course | null>(null);
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [description, setDescription] = useState("");
  const [lessonTitle, setLessonTitle] = useState("");
  const [lessonContent, setLessonContent] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [questions, setQuestions] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  const say = useCallback((msg: Msg) => setMessages((prev) => [...prev.slice(-60), msg]), []);
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages]);

  const refreshCourses = useCallback(async () => {
    const { ok, data } = await call({ action: "list_courses" });
    if (ok && Array.isArray(data.courses)) setCourses(data.courses as Course[]);
  }, []);
  useEffect(() => {
    void refreshCourses();
  }, [refreshCourses]);

  const errorText = (data: Record<string, unknown>) => {
    const details = Array.isArray(data.details) ? (data.details as string[]).join("\n") : "";
    const map: Record<string, string> = {
      "not-configured": t("الذكاء الاصطناعي غير مفعّل بعد (لا مفاتيح) — تقدر تكمل يدويًا من نفس المحادثة.", "AI is not configured yet (no keys) — you can still continue manually here."),
      quota: t("وصلت لحد الذكاء الاصطناعي اليومي المجاني. جرّب بكرة.", "Daily free AI limit reached. Try tomorrow."),
      "provider-failed": t("مزود الذكاء الاصطناعي مشغول الآن، جرّب تاني.", "AI provider is busy, try again."),
      forbidden: t("الدورة دي مش بتاعتك.", "This course is not yours."),
      "publish-incomplete": t("الدورة ناقصة قبل النشر:", "Course is incomplete before publishing:"),
      "questions-invalid": t("الأسئلة غير صالحة:", "Questions are invalid:"),
      "video-invalid": t("رابط الفيديو غير صالح.", "Video link is invalid."),
    };
    const base = map[String(data.error)] ?? t("حصل خطأ، جرّب تاني.", "Something failed, try again.");
    return details ? `${base}\n${details}` : base;
  };

  const askAi = async (text: string) => {
    if (!text.trim() || busy) return;
    say({ role: "user", text });
    setBusy(true);
    const history = messages
      .filter((m) => m.role !== "system")
      .slice(-6)
      .map((m) => ({ role: m.role, content: m.text }));
    const { ok, data } = await call({ action: "chat", message: text, history });
    setBusy(false);
    if (ok) say({ role: "assistant", text: String(data.text ?? "") });
    else say({ role: "system", text: errorText(data) });
  };

  const createCourse = async () => {
    const title = input.trim();
    if (!title || busy) return;
    if (!window.confirm(t(`إنشاء دورة مسودة باسم «${title}»؟`, `Create draft course "${title}"?`))) return;
    setBusy(true);
    const { ok, data } = await call({
      action: "create_course",
      confirm: true,
      title_ar: title,
      description_ar: description,
    });
    setBusy(false);
    if (!ok) return say({ role: "system", text: errorText(data) });
    const created = data.course as Course;
    setCourse(created);
    setLesson(null);
    setInput("");
    void refreshCourses();
    say({
      role: "system",
      text: t(`تم إنشاء المسودة «${created.title_ar || created.title_en}». دلوقتي أضف درسًا وارفع الفيديو.`, `Draft "${created.title_en || created.title_ar}" created. Now add a lesson and upload its video.`),
      link: { href: String(data.preview_path), label: t("رابط معاينة المسودة", "Draft preview link") },
    });
  };

  const addLesson = async () => {
    if (!course || !lessonTitle.trim() || busy) return;
    if (!window.confirm(t(`إضافة درس «${lessonTitle}» كمسودة؟`, `Add lesson "${lessonTitle}" as draft?`))) return;
    setBusy(true);
    const { ok, data } = await call({
      action: "add_lesson",
      confirm: true,
      course_id: course.id,
      title_ar: lessonTitle,
      content_ar: lessonContent,
      video_url: videoUrl,
    });
    setBusy(false);
    if (!ok) return say({ role: "system", text: errorText(data) });
    const created = data.lesson as Lesson;
    setLesson(created);
    say({
      role: "system",
      text: t("تمت إضافة الدرس كمسودة. ارفع فيديو الدرس من هنا، أو الصق رابط فيديو قبل الإضافة.", "Lesson added as draft. Upload its video here."),
      link: { href: String(data.preview_path), label: t("معاينة الدرس", "Lesson preview") },
    });
  };

  const addExam = async () => {
    if (!course || !questions.trim() || busy) return;
    if (!window.confirm(t("حفظ أسئلة الامتحان كمسودة؟ راجع علامة * عند كل إجابة صحيحة.", "Save exam questions as draft? Check the * on each correct answer."))) return;
    setBusy(true);
    const { ok, data } = await call({
      action: "add_exam",
      confirm: true,
      course_id: course.id,
      lesson_id: lesson?.id ?? null,
      questions,
    });
    setBusy(false);
    if (!ok) return say({ role: "system", text: errorText(data) });
    say({
      role: "system",
      text: t(`تم حفظ الامتحان كمسودة (${String(data.questions_count)} سؤال).`, `Exam saved as draft (${String(data.questions_count)} questions).`),
      link: { href: String(data.preview_path), label: t("معاينة الامتحان", "Exam preview") },
    });
  };

  const publish = async () => {
    if (!course || busy) return;
    if (!window.confirm(t(`نشر دورة «${course.title_ar || course.title_en}» للطلاب؟`, `Publish "${course.title_en || course.title_ar}" to students?`))) return;
    setBusy(true);
    const { ok, data } = await call({ action: "publish", confirm: true, course_id: course.id });
    setBusy(false);
    if (!ok) return say({ role: "system", text: errorText(data) });
    setCourse({ ...course, status: "published" });
    void refreshCourses();
    say({
      role: "system",
      text: t("تم نشر الدورة 🎉", "Course published 🎉"),
      link: { href: String(data.public_path), label: t("رابط الدورة المنشورة", "Published course link") },
    });
  };

  return (
    <div className={styles.wrap} dir={isEnglish ? "ltr" : "rtl"}>
      {!aiEnabled && (
        <p className={styles.notice} role="status">
          {t("الاقتراحات بالذكاء الاصطناعي غير مفعّلة بعد، لكن إنشاء الدورة والفيديو والأسئلة والنشر شغالين يدويًا من هنا.", "AI suggestions are not enabled yet, but course/video/questions/publish work manually here.")}
        </p>
      )}

      <div className={styles.messages} aria-live="polite">
        {messages.map((msg, index) => (
          <div key={index} className={`${styles.msg} ${styles[msg.role]}`}>
            <p>{msg.text}</p>
            {msg.link && (
              <Link href={msg.link.href} className={styles.previewLink}>
                🔗 {msg.link.label}
              </Link>
            )}
          </div>
        ))}
        <div ref={endRef} />
      </div>

      <section className={styles.card}>
        <h2>{t("١) اسم الدورة", "1) Course name")}</h2>
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={t("مثال: الحقن العضلي للمبتدئين", "e.g. Intramuscular injection basics")}
          maxLength={160}
        />
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder={t("وصف قصير (اختياري)", "Short description (optional)")}
          rows={2}
          maxLength={5000}
        />
        <div className={styles.row}>
          <button type="button" className={styles.primary} disabled={busy || !input.trim()} onClick={createCourse}>
            {t("إنشاء كمسودة", "Create draft")}
          </button>
          <button type="button" disabled={busy || !input.trim()} onClick={() => void askAi(t(`اقترح عنوانًا ووصفًا لدورة تمريض عن: ${input}`, `Suggest a title and description for a nursing course about: ${input}`))}>
            {t("اسأل AI يقترح", "Ask AI to suggest")}
          </button>
        </div>
        {courses.length > 0 && (
          <label className={styles.pick}>
            {t("أو اختر دورة من دوراتك:", "Or pick one of your courses:")}
            <select
              value={course?.id ?? ""}
              onChange={(e) => {
                const picked = courses.find((c) => c.id === e.target.value) ?? null;
                setCourse(picked);
                setLesson(null);
                if (picked)
                  say({
                    role: "system",
                    text: t(`اخترت «${picked.title_ar || picked.title_en}» (${picked.status === "published" ? "منشورة" : "مسودة"}).`, `Selected "${picked.title_en || picked.title_ar}" (${picked.status}).`),
                    link: { href: `/dashboard/instructor/courses/${picked.id}`, label: t("رابط المعاينة", "Preview link") },
                  });
              }}
            >
              <option value="">{t("— اختر —", "— pick —")}</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {(isEnglish ? c.title_en || c.title_ar : c.title_ar || c.title_en) + ` (${c.status})`}
                </option>
              ))}
            </select>
          </label>
        )}
      </section>

      {course && (
        <section className={styles.card}>
          <h2>{t("٢) درس + فيديو", "2) Lesson + video")}</h2>
          <input value={lessonTitle} onChange={(e) => setLessonTitle(e.target.value)} placeholder={t("عنوان الدرس", "Lesson title")} maxLength={160} />
          <textarea value={lessonContent} onChange={(e) => setLessonContent(e.target.value)} placeholder={t("محتوى الدرس (مطلوب قبل النشر)", "Lesson content (required before publishing)")} rows={3} />
          <input value={videoUrl} onChange={(e) => setVideoUrl(e.target.value)} placeholder={t("رابط فيديو يوتيوب/مباشر (اختياري — أو ارفع ملف بعد إضافة الدرس)", "YouTube/direct video link (optional — or upload a file after adding)")} />
          <button type="button" className={styles.primary} disabled={busy || !lessonTitle.trim()} onClick={addLesson}>
            {t("إضافة الدرس كمسودة", "Add lesson as draft")}
          </button>
          {lesson && (
            <div className={styles.upload}>
              <p>{t(`ارفع فيديو «${lesson.title_ar || lesson.title_en}» (MP4/WebM حتى 50MB):`, `Upload video for "${lesson.title_en || lesson.title_ar}" (MP4/WebM up to 50MB):`)}</p>
              <MultiFileResourceUpload courseId={course.id} lessonId={lesson.id} isEnglish={isEnglish} />
            </div>
          )}
        </section>
      )}

      {course && (
        <section className={styles.card}>
          <h2>{t("٣) أسئلة الامتحان", "3) Exam questions")}</h2>
          <p className={styles.hint}>
            {t("الصق الأسئلة: سؤال في سطر، كل اختيار في سطر، وعلامة * قبل الإجابة الصحيحة، وسطر فاضي بين كل سؤال.", "Paste questions: question line, one option per line, * before the correct answer, blank line between questions.")}
          </p>
          <textarea
            value={questions}
            onChange={(e) => setQuestions(e.target.value)}
            rows={8}
            placeholder={t("ما أول إجراء قبل الحقن؟\n* غسل اليدين\nارتداء القفازين\n\nسؤال تاني؟\n* صح\nخطأ", "First step before injection?\n* Hand washing\nGloves\n\nAnother?\n* True\nFalse")}
          />
          <div className={styles.row}>
            <button type="button" className={styles.primary} disabled={busy || !questions.trim()} onClick={addExam}>
              {t("حفظ الأسئلة كمسودة", "Save questions as draft")}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void askAi(
                  t(
                    `اقترح 5 أسئلة امتحان عن درس «${lessonTitle || course.title_ar}» بصيغة اللصق مع علامة * عند الإجابة الصحيحة، وهراجعها بنفسي قبل الحفظ.`,
                    `Suggest 5 exam questions about "${lessonTitle || course.title_en}" in paste format with * on correct answers; I will review before saving.`
                  )
                )
              }
            >
              {t("اسأل AI يقترح أسئلة", "Ask AI for questions")}
            </button>
          </div>
        </section>
      )}

      {course && (
        <section className={styles.card}>
          <h2>{t("٤) المعاينة والنشر", "4) Preview & publish")}</h2>
          <div className={styles.row}>
            <Link href={`/dashboard/instructor/courses/${course.id}`} className={styles.previewLink}>
              🔗 {t("رابط معاينة المسودة", "Draft preview link")}
            </Link>
            <button type="button" className={styles.primary} disabled={busy || course.status === "published"} onClick={publish}>
              {course.status === "published" ? t("منشورة ✓", "Published ✓") : t("انشر الدورة", "Publish course")}
            </button>
          </div>
        </section>
      )}

      <form
        className={styles.chatRow}
        onSubmit={(e) => {
          e.preventDefault();
          const text = input.trim();
          if (text) void askAi(text);
        }}
      >
        <input value={input} onChange={(e) => setInput(e.target.value)} placeholder={t("اسأل المساعد أي حاجة عن دورتك…", "Ask the assistant anything about your course…")} maxLength={2000} />
        <button type="submit" className={styles.primary} disabled={busy || !input.trim()}>
          {busy ? "…" : t("إرسال", "Send")}
        </button>
      </form>
    </div>
  );
}
