"use client";

import { useState } from "react";
import { saveExamQuestionsAction } from "@/app/exams/actions";
import { parsePastedQuestions, type ParsedPasteQuestion } from "@/lib/exam-paste";
import { DragHandle, UpDownButtons, usePointerDrag } from "@/components/drag-reorder";
import { moveBy, reorderByTarget } from "@/lib/reorder";

export type BuilderQuestion = {
  question_type: "mcq" | "true_false" | "multiple_choice" | "essay";
  prompt_ar: string;
  prompt_en: string;
  options: string[];
  /** Correct option texts: 1 for mcq / true_false, 1+ for multiple_choice, [] for essay. */
  correct: string[];
  points: number;
};

type QuestionState = BuilderQuestion & { key: string };

const QUESTION_TYPES = [
  { value: "mcq", label: "اختيار واحد" },
  { value: "true_false", label: "صح أو خطأ" },
  { value: "multiple_choice", label: "اختيارات متعددة" },
  { value: "essay", label: "مقالي — تصحيح يدوي" },
] as const;

function newKey(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `q-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function blankQuestion(): QuestionState {
  return { key: newKey(), question_type: "mcq", prompt_ar: "", prompt_en: "", options: ["", ""], correct: [], points: 1 };
}

function toState(question: BuilderQuestion): QuestionState {
  return { ...question, key: newKey() };
}

function fromParsed(question: ParsedPasteQuestion): QuestionState {
  return {
    key: newKey(),
    question_type: question.question_type,
    prompt_ar: question.prompt_ar,
    prompt_en: question.prompt_en,
    options: question.options,
    correct: question.question_type === "multiple_choice" ? question.answers : question.question_type === "essay" ? [] : [question.answer],
    points: question.points,
  };
}

function toPayload(question: QuestionState) {
  return {
    prompt_ar: question.prompt_ar,
    prompt_en: question.prompt_en,
    question_type: question.question_type,
    options: question.question_type === "essay" ? [] : question.options,
    answer: question.question_type === "multiple_choice" || question.question_type === "essay" ? "" : (question.correct[0] ?? ""),
    answers: question.question_type === "multiple_choice" ? [...question.correct].sort() : [],
    points: question.points,
  };
}

/**
 * Google-Forms-like exam builder: question cards you add, duplicate,
 * reorder and save in one click. Positions are assigned automatically
 * from the card order — nobody numbers questions by hand. A paste box
 * imports whole questions at once (see lib/exam-paste.ts for the format).
 */
export function ExamFormBuilder({ courseId, examId, initialQuestions }: {
  courseId: string;
  examId: string;
  initialQuestions: BuilderQuestion[];
}) {
  const [questions, setQuestions] = useState<QuestionState[]>(() => initialQuestions.map(toState));
  const [pasteText, setPasteText] = useState("");
  const [pasteReport, setPasteReport] = useState("");
  const [clientError, setClientError] = useState("");
  const { draggingId, startDrag } = usePointerDrag();

  function update(index: number, patch: Partial<QuestionState>) {
    setQuestions((current) => current.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  }

  function changeType(index: number, next: QuestionState["question_type"]) {
    const current = questions[index];
    if (next === "essay") return update(index, { question_type: next, options: [], correct: [] });
    if (next === "true_false") return update(index, { question_type: next, options: ["صح", "خطأ"], correct: [] });
    const options = current.options.length >= 2 ? current.options : ["", ""];
    const correct = current.correct.filter((value) => options.includes(value)).slice(0, next === "mcq" ? 1 : undefined);
    update(index, { question_type: next, options, correct });
  }

  function toggleCorrect(index: number, option: string) {
    const current = questions[index];
    if (current.question_type === "multiple_choice") {
      const correct = current.correct.includes(option) ? current.correct.filter((value) => value !== option) : [...current.correct, option];
      update(index, { correct });
    } else {
      update(index, { correct: [option] });
    }
  }

  function move(index: number, delta: -1 | 1) {
    setQuestions((current) => moveBy(current, index, delta));
  }

  function moveOption(questionIndex: number, optionIndex: number, delta: -1 | 1) {
    const question = questions[questionIndex];
    const options = moveBy(question.options, optionIndex, delta);
    if (options !== question.options) update(questionIndex, { options });
  }

  // Drag (mouse + touch) for question cards. Order persists on the
  // existing "save all questions" submit: positions are assigned 0..N
  // from card order server-side. Escape rolls back to the pre-drag order.
  function questionDrag(question: QuestionState) {
    return (event: React.PointerEvent) => {
      const snapshot = questions;
      startDrag(event, question.key, "question", (dragId, target) => {
        if (!target.targetId) return;
        setQuestions((current) =>
          reorderByTarget(
            current,
            current.findIndex((item) => item.key === dragId),
            current.findIndex((item) => item.key === target.targetId),
            target.before
          )
        );
      }, (_dragId, cancelled) => { if (cancelled) setQuestions(snapshot); });
    };
  }

  // Drag for options inside one question. Options are plain strings, so
  // identity is index-based ("qIndex:optionIndex") and onMove returns the
  // dragged option's new index. The correct-answer marks follow the
  // option TEXT, so reordering never changes which answer is correct.
  function optionDrag(questionIndex: number, optionIndex: number) {
    return (event: React.PointerEvent) => {
      const snapshot = questions;
      startDrag(event, `${questionIndex}:${optionIndex}`, "option", (dragId, target) => {
        if (!target.targetId) return;
        const [dragQ, dragO] = dragId.split(":").map(Number);
        const [targetQ, targetO] = target.targetId.split(":").map(Number);
        if (dragQ !== targetQ) return;
        let nextIndex = dragO;
        setQuestions((current) => {
          const question = current[dragQ];
          const options = reorderByTarget(question.options, dragO, targetO, target.before);
          if (options === question.options) return current;
          nextIndex = options.indexOf(question.options[dragO]);
          // Duplicate/empty option texts make indexOf ambiguous; fall
          // back to the computed insertion slot.
          if (question.options.filter((value) => value === question.options[dragO]).length > 1) {
            nextIndex = target.before ? targetO : targetO + 1;
            if (dragO < nextIndex) nextIndex -= 1;
          }
          return current.map((item, i) => (i === dragQ ? { ...item, options } : item));
        });
        return `${dragQ}:${nextIndex}`;
      }, (_dragId, cancelled) => { if (cancelled) setQuestions(snapshot); });
    };
  }

  function importPaste() {
    const { questions: imported, errors } = parsePastedQuestions(pasteText);
    if (imported.length) {
      setQuestions((current) => [...current, ...imported.map(fromParsed)]);
      setPasteText("");
    }
    setPasteReport(
      [
        imported.length ? `تم استيراد ${imported.length} سؤالًا — راجعها ثم احفظ.` : "لم يُستورد أي سؤال.",
        ...errors,
      ].join("\n")
    );
  }

  function validateSubmit(event: React.FormEvent<HTMLFormElement>) {
    for (const [index, question] of questions.entries()) {
      const label = `السؤال ${index + 1}`;
      if (!question.prompt_ar.trim()) { event.preventDefault(); setClientError(`${label}: اكتب نص السؤال.`); return; }
      if (question.question_type !== "essay") {
        const options = question.options.map((option) => option.trim()).filter(Boolean);
        if (options.length < 2) { event.preventDefault(); setClientError(`${label}: أضف خيارين على الأقل.`); return; }
        if (new Set(options).size !== options.length) { event.preventDefault(); setClientError(`${label}: الخيارات مكررة.`); return; }
        if (question.correct.length === 0) { event.preventDefault(); setClientError(`${label}: حدد الإجابة الصحيحة.`); return; }
      }
    }
    setClientError("");
  }

  return (
    <div className="exam-builder">
      <section className="detail-card exam-paste-card">
        <h3>استيراد أسئلة باللصق</h3>
        <p>الصق أسئلة جاهزة — سؤال في كل مجموعة، سطر فارغ بين الأسئلة، وعلامة * قبل الإجابة الصحيحة. مثال:</p>
        <pre dir="rtl">ما هو أول إجراء قبل سحب الدم؟
* غسل اليدين
ارتداء القفازين
تحضير الأدوات</pre>
        <p>سؤال بلا خيارات يصبح سؤالًا مقاليًا. خيارا صح/خطأ يصبحان سؤال صح أو خطأ. علامتا * أو أكثر تعني اختيارات متعددة.</p>
        <label>الصق الأسئلة هنا<textarea value={pasteText} onChange={(event) => setPasteText(event.target.value)} rows={6} placeholder={"سؤال؟\n* الإجابة الصحيحة\nخيار آخر"} /></label>
        <div><button type="button" className="button button-secondary" onClick={importPaste}>استيراد الأسئلة</button></div>
        {pasteReport && <p className="builder-notice" style={{ whiteSpace: "pre-line" }}>{pasteReport}</p>}
      </section>

      <form action={saveExamQuestionsAction} onSubmit={validateSubmit} className="exam-builder-form">
        <input type="hidden" name="course_id" value={courseId} />
        <input type="hidden" name="exam_id" value={examId} />
        <input type="hidden" name="questions" value={JSON.stringify(questions.map(toPayload))} />
        {questions.length === 0 ? (
          <div className="platform-state"><h3>لا توجد أسئلة بعد</h3><p>أضف أول سؤال بالزر أدناه أو الصق مجموعة أسئلة جاهزة أعلاه.</p></div>
        ) : questions.map((question, index) => (
          <article className="detail-card exam-question-card" key={question.key} data-dnd-question={question.key} style={draggingId === question.key ? { opacity: 0.55 } : undefined}>
            <div className="exam-question-head">
              <DragHandle label="اسحب السؤال لإعادة ترتيبه" onPointerDown={questionDrag(question)} />
              <strong>السؤال {index + 1}</strong>
              <label>النوع<select value={question.question_type} onChange={(event) => changeType(index, event.target.value as QuestionState["question_type"])}>{QUESTION_TYPES.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}</select></label>
              <label>الدرجة<input type="number" min="0.1" step="0.1" value={question.points} onChange={(event) => update(index, { points: Number(event.target.value) || 1 })} /></label>
              <span className="exam-question-tools">
                <UpDownButtons onUp={() => move(index, -1)} onDown={() => move(index, 1)} disableUp={index === 0} disableDown={index === questions.length - 1} upLabel="انقل السؤال لأعلى" downLabel="انقل السؤال لأسفل" />
                <button type="button" className="button button-small button-secondary" onClick={() => setQuestions((current) => [...current.slice(0, index + 1), toState({ ...question }), ...current.slice(index + 1)])}>نسخ</button>
                <button type="button" className="button button-small button-danger" onClick={() => setQuestions((current) => current.filter((_, i) => i !== index))}>حذف</button>
              </span>
            </div>
            <label>السؤال بالعربية<textarea value={question.prompt_ar} onChange={(event) => update(index, { prompt_ar: event.target.value })} required rows={2} /></label>
            <label>السؤال بالإنجليزية (اختياري — يُترجم تلقائيًا عند الحفظ)<input value={question.prompt_en} onChange={(event) => update(index, { prompt_en: event.target.value })} /></label>
            {question.question_type !== "essay" && (
              <div className="exam-options">
                <p>الخيارات — حدد الإجابة الصحيحة:</p>
                {question.options.map((option, optionIndex) => (
                  <div className="exam-option-row" key={optionIndex} data-dnd-option={`${index}:${optionIndex}`} style={draggingId === `${index}:${optionIndex}` ? { opacity: 0.55 } : undefined}>
                    <DragHandle label="اسحب الخيار لإعادة ترتيبه" onPointerDown={optionDrag(index, optionIndex)} />
                    <input
                      type={question.question_type === "multiple_choice" ? "checkbox" : "radio"}
                      name={`correct-${question.key}`}
                      checked={question.correct.includes(option) && option.trim() !== ""}
                      onChange={() => option.trim() && toggleCorrect(index, option)}
                      aria-label="إجابة صحيحة"
                    />
                    <input value={option} onChange={(event) => update(index, { options: question.options.map((value, i) => (i === optionIndex ? event.target.value : value)) })} placeholder={`خيار ${optionIndex + 1}`} />
                    <UpDownButtons onUp={() => moveOption(index, optionIndex, -1)} onDown={() => moveOption(index, optionIndex, 1)} disableUp={optionIndex === 0} disableDown={optionIndex === question.options.length - 1} upLabel="انقل الخيار لأعلى" downLabel="انقل الخيار لأسفل" />
                    <button type="button" className="button button-small button-secondary" onClick={() => update(index, { options: question.options.filter((_, i) => i !== optionIndex), correct: question.correct.filter((value) => value !== option) })} disabled={question.options.length <= 2}>✕</button>
                  </div>
                ))}
                <button type="button" className="button button-small button-secondary" onClick={() => update(index, { options: [...question.options, ""] })}>+ إضافة خيار</button>
              </div>
            )}
          </article>
        ))}
        <div className="exam-builder-actions">
          <button type="button" className="button button-secondary" onClick={() => setQuestions((current) => [...current, blankQuestion()])}>+ إضافة سؤال</button>
          <button type="submit" className="button button-primary">حفظ كل الأسئلة ({questions.length})</button>
        </div>
        {clientError && <p className="builder-notice" role="alert">{clientError}</p>}
        <p><small>يُحفظ الترتيب كما هو ظاهر هنا — لا حاجة لترقيم يدوي. إن كان للامتحان محاولات مسلَّمة من قبل، لن يُستبدل حفظ الأسئلة حمايةً لسجل الدرجات.</small></p>
      </form>
    </div>
  );
}
