/**
 * Paste-to-questions parser for the Google-Forms-like exam builder.
 *
 * Format (one question per block, blocks separated by a blank line):
 *
 *   ما هو أول إجراء قبل سحب الدم؟
 *   * غسل اليدين
 *   ارتداء القفازين
 *   تحضير الأدوات
 *
 *   هل يجب تعقيم موضع الحقن قبل الحقن العضلي؟
 *   * صح
 *   خطأ
 *
 * Rules:
 * - First non-empty line of a block is the question (Arabic; English is
 *   auto-filled server-side on save).
 * - Following lines are options. A leading `*` marks a correct option.
 * - Options exactly صح/خطأ (or true/false) become a true/false question.
 * - One marked option -> mcq; two or more -> multiple_choice.
 * - A block with no options becomes an essay question.
 * - A block with options but NO marked correct option is an error — a
 *   correct answer is never invented.
 */

export type PasteQuestionType = "mcq" | "true_false" | "multiple_choice" | "essay";

export type ParsedPasteQuestion = {
  prompt_ar: string;
  prompt_en: string;
  question_type: PasteQuestionType;
  options: string[];
  /** Correct option text (mcq / true_false). Empty for essay / multiple_choice. */
  answer: string;
  /** Correct option texts (multiple_choice only). */
  answers: string[];
  points: number;
};

export type PasteParseResult = {
  questions: ParsedPasteQuestion[];
  /** Human-readable problems, one per bad block (Arabic). */
  errors: string[];
};

export const MAX_PASTED_QUESTIONS = 50;
export const MAX_OPTION_LENGTH = 200;
export const MAX_OPTIONS_PER_QUESTION = 20;

const TRUE_VALUES = new Set(["صح", "true", "True", "TRUE", "✓"]);
const FALSE_VALUES = new Set(["خطأ", "false", "False", "FALSE", "✗"]);

function isTrueFalsePair(options: string[]): boolean {
  if (options.length !== 2) return false;
  const [a, b] = options.map((item) => item.trim());
  return (TRUE_VALUES.has(a) && FALSE_VALUES.has(b)) || (TRUE_VALUES.has(b) && FALSE_VALUES.has(a));
}

export function parsePastedQuestions(input: string): PasteParseResult {
  const questions: ParsedPasteQuestion[] = [];
  const errors: string[] = [];
  const blocks = input
    .split(/\r?\n\s*\r?\n/)
    .map((block) => block.split(/\r?\n/).map((line) => line.trim()).filter(Boolean))
    .filter((lines) => lines.length > 0);
  for (const [blockIndex, lines] of blocks.entries()) {
    const label = `السؤال ${blockIndex + 1}`;
    if (questions.length >= MAX_PASTED_QUESTIONS) {
      errors.push(`تم تجاهل باقي الأسئلة بعد ${MAX_PASTED_QUESTIONS} سؤالًا (الحد الأقصى).`);
      break;
    }
    const [prompt, ...rawOptions] = lines;
    if (prompt.length > 5000) {
      errors.push(`${label}: نص السؤال أطول من المسموح.`);
      continue;
    }
    if (rawOptions.length === 0) {
      questions.push({ prompt_ar: prompt, prompt_en: "", question_type: "essay", options: [], answer: "", answers: [], points: 1 });
      continue;
    }
    if (rawOptions.length > MAX_OPTIONS_PER_QUESTION) {
      errors.push(`${label}: عدد الخيارات أكثر من ${MAX_OPTIONS_PER_QUESTION}.`);
      continue;
    }
    const options: string[] = [];
    const correct: string[] = [];
    let badOption = false;
    for (const raw of rawOptions) {
      const marked = raw.startsWith("*");
      const value = (marked ? raw.slice(1) : raw).trim();
      if (!value) { badOption = true; break; }
      if (value.length > MAX_OPTION_LENGTH) { badOption = true; break; }
      options.push(value);
      if (marked) correct.push(value);
    }
    if (badOption) {
      errors.push(`${label}: أحد الخيارات فارغ أو أطول من ${MAX_OPTION_LENGTH} حرفًا.`);
      continue;
    }
    if (new Set(options).size !== options.length) {
      errors.push(`${label}: الخيارات مكررة.`);
      continue;
    }
    if (correct.length === 0) {
      errors.push(`${label}: لم تحدد الإجابة الصحيحة بعلامة * — لن نخمن إجابة صحيحة.`);
      continue;
    }
    if (isTrueFalsePair(options)) {
      questions.push({ prompt_ar: prompt, prompt_en: "", question_type: "true_false", options, answer: correct[0], answers: [], points: 1 });
    } else if (correct.length === 1) {
      questions.push({ prompt_ar: prompt, prompt_en: "", question_type: "mcq", options, answer: correct[0], answers: [], points: 1 });
    } else {
      questions.push({ prompt_ar: prompt, prompt_en: "", question_type: "multiple_choice", options, answer: "", answers: [...correct].sort(), points: 1 });
    }
  }
  return { questions, errors };
}
