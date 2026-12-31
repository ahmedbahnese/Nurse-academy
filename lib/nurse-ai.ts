/**
 * Nurse AI free-provider layer (Batch 33, Ahmed: «مزود nurse ai المجاني»).
 *
 * SERVER-ONLY: reads GEMINI_API_KEY / GROQ_API_KEY from the environment.
 * Never import from a client component; keys must never reach the browser.
 * No new dependencies: plain fetch against the providers' HTTPS APIs.
 *
 * Chain (same pattern as Sahty): Gemini primary -> Groq fallback (two
 * models). Any provider error falls through to the next; only a real
 * successful answer consumes the daily quota (counted in ai_messages by
 * the API route). With NO keys configured the feature is honestly
 * disconnected: isNurseAiEnabled() is false, the page shows the
 * disconnected state, and the chat endpoint returns 503 — it never
 * fabricates an answer.
 *
 * Env (Vercel Production, server-side only — see .env.example):
 *   GEMINI_API_KEY        free Google AI Studio key (primary)
 *   GEMINI_MODEL          optional, default gemini-3.6-flash
 *   GROQ_API_KEY          free Groq key (fallback)
 *   GROQ_MODEL            optional, default openai/gpt-oss-120b
 *   GROQ_FALLBACK_MODEL   optional, default qwen/qwen3.8-27b
 *   NURSE_AI_DAILY_LIMIT  optional per-user daily answers, default 20
 *   NURSE_AI_GLOBAL_DAILY_LIMIT optional all-users daily cap, default 200
 *   FREE_TIER_AI_DISABLED=1 kill switch (Batch 36 free-tier guardrails)
 */

type Env = Record<string, string | undefined>;

export type NurseAiConfig = {
  geminiKey: string;
  geminiModel: string;
  groqKey: string;
  groqModel: string;
  groqFallbackModel: string;
  dailyLimit: number;
  globalDailyLimit: number;
  disabled: boolean;
};

function clean(value: string | undefined): string {
  return (value ?? "").trim();
}

export function getNurseAiConfig(env: Env = process.env): NurseAiConfig {
  const limit = Number(clean(env.NURSE_AI_DAILY_LIMIT));
  const globalLimit = Number(clean(env.NURSE_AI_GLOBAL_DAILY_LIMIT));
  const disabledFlag = clean(env.FREE_TIER_AI_DISABLED || env.NURSE_AI_DISABLED).toLowerCase();
  return {
    geminiKey: clean(env.GEMINI_API_KEY),
    geminiModel: clean(env.GEMINI_MODEL) || "gemini-3.6-flash",
    groqKey: clean(env.GROQ_API_KEY),
    groqModel: clean(env.GROQ_MODEL) || "openai/gpt-oss-120b",
    groqFallbackModel: clean(env.GROQ_FALLBACK_MODEL) || "qwen/qwen3.8-27b",
    dailyLimit: Number.isInteger(limit) && limit > 0 && limit <= 500 ? limit : 20,
    globalDailyLimit: Number.isInteger(globalLimit) && globalLimit > 0 && globalLimit <= 5000 ? globalLimit : 200,
    disabled: ["1", "true", "yes", "on"].includes(disabledFlag),
  };
}

/** Enabled only when at least one real provider key is configured. */
export function isNurseAiEnabled(env: Env = process.env): boolean {
  const config = getNurseAiConfig(env);
  return !config.disabled && Boolean(config.geminiKey || config.groqKey);
}

/** Provider free quota exhausted (HTTP 429) — distinct so the route can
 *  answer gracefully instead of a generic failure. */
export class NurseAiQuotaError extends Error {
  constructor(provider: string) {
    super(`${provider} quota`);
    this.name = "NurseAiQuotaError";
  }
}

export const NURSE_AI_SYSTEM_PROMPT = [
  "You are Nurse AI, the learning assistant of Nurse Academy, a free nursing-education platform in Egypt.",
  "Scope: nursing education only — explain nursing concepts, procedures, checklists, exam preparation, and study help, in the user's language (Arabic or English).",
  "You are NOT a doctor and this is NOT medical care: never diagnose a specific person, never prescribe or give medication dosages, and never replace clinical judgement or a supervising physician/nurse educator.",
  "If the user describes a current emergency (severe chest pain, breathing difficulty, unconsciousness, heavy bleeding, seizure, severe allergic reaction, suicidal intent), tell them to call ambulance 123 in Egypt immediately and keep the reply short and focused on getting help.",
  "Be accurate and cautious: if unsure, say so. Do not invent course names, prices, schedules, or platform data — if asked about the platform, say to check the published catalogue on the site.",
  "Keep answers clear, structured and brief. End clinical topics with a one-line reminder that this is education, not a substitute for a doctor or the supervising team.",
].join("\n");

const EMERGENCY_PATTERNS = [
  /ألم (شديد )?(في )?الصدر|وجع (في )?الصدر|ضيق تنفس شديد|مش قادر أتنفس|لا أستطيع التنفس|فقدان الوعي|فاقد الوعي|نزيف شديد|نزيف لا يتوقف|تشنجات|انتحار|أقتل نفسي|حساسية شديدة|تورم (الوجه|الشفتين)/,
  /severe chest pain|can't breathe|cannot breathe|unconscious|heavy bleeding|seizure|suicid|kill myself|severe allergic/i,
];

/** Deterministic emergency pre-check: runs before quota and providers. */
export function isEmergencyMessage(message: string): boolean {
  return EMERGENCY_PATTERNS.some((pattern) => pattern.test(message));
}

export function emergencyReply(locale: "ar" | "en"): string {
  return locale === "en"
    ? "This sounds like an emergency. Call an ambulance on 123 (Egypt) immediately, or go to the nearest emergency department. Do not wait for an AI reply."
    : "يبدو أن هذه حالة طارئة. اتصل بالإسعاف على 123 فورًا، أو توجه إلى أقرب قسم طوارئ. لا تنتظر ردًا من الذكاء الاصطناعي.";
}

/** Start of today in Africa/Cairo as an ISO instant (quota window). */
export function cairoDayStartIso(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  // Cairo is UTC+2 year-round since 2023 DST reintroduction is +3 in
  // summer; compute the offset for this date instead of assuming.
  const asUtc = new Date(`${parts}T00:00:00Z`);
  const cairoWall = new Date(asUtc.toLocaleString("en-US", { timeZone: "Africa/Cairo" }));
  const offsetMs = cairoWall.getTime() - asUtc.getTime();
  return new Date(asUtc.getTime() - offsetMs).toISOString();
}

export type NurseAiTurn = { role: "user" | "assistant"; content: string };

async function callGemini(config: NurseAiConfig, history: NurseAiTurn[], message: string): Promise<string> {
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.geminiModel)}:generateContent`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": config.geminiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: NURSE_AI_SYSTEM_PROMPT }] },
        contents: [
          ...history.map((turn) => ({ role: turn.role === "assistant" ? "model" : "user", parts: [{ text: turn.content }] })),
          { role: "user", parts: [{ text: message }] },
        ],
        generationConfig: { temperature: 0.4, maxOutputTokens: 1200 },
      }),
      signal: AbortSignal.timeout(30000),
    }
  );
  if (response.status === 429) throw new NurseAiQuotaError("gemini");
  if (!response.ok) throw new Error(`gemini ${response.status}`);
  const data = (await response.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const text = (data.candidates?.[0]?.content?.parts ?? []).map((part) => part.text ?? "").join("").trim();
  if (!text) throw new Error("gemini empty");
  return text;
}

async function callGroq(config: NurseAiConfig, model: string, history: NurseAiTurn[], message: string): Promise<string> {
  const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${config.groqKey}` },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: NURSE_AI_SYSTEM_PROMPT },
        ...history,
        { role: "user", content: message },
      ],
      temperature: 0.4,
      max_tokens: 1200,
    }),
    signal: AbortSignal.timeout(30000),
  });
  if (response.status === 429) throw new NurseAiQuotaError("groq");
  if (!response.ok) throw new Error(`groq ${response.status}`);
  const data = (await response.json()) as { choices?: { message?: { content?: string } }[] };
  const text = (data.choices?.[0]?.message?.content ?? "").trim();
  if (!text) throw new Error("groq empty");
  return text;
}

export type NurseAiAnswer = { text: string; provider: "gemini" | "groq" };

/**
 * Try Gemini, then Groq models, in order. Throws only when every
 * configured provider fails (caller maps that to an honest error;
 * quota is not consumed). Never returns fabricated text.
 */
export async function askNurseAi(
  history: NurseAiTurn[],
  message: string,
  env: Env = process.env
): Promise<NurseAiAnswer> {
  const config = getNurseAiConfig(env);
  const attempts: { provider: "gemini" | "groq"; run: () => Promise<string> }[] = [];
  if (config.geminiKey) attempts.push({ provider: "gemini", run: () => callGemini(config, history, message) });
  if (config.groqKey) {
    attempts.push({ provider: "groq", run: () => callGroq(config, config.groqModel, history, message) });
    if (config.groqFallbackModel && config.groqFallbackModel !== config.groqModel) {
      attempts.push({ provider: "groq", run: () => callGroq(config, config.groqFallbackModel, history, message) });
    }
  }
  if (!attempts.length) throw new Error("nurse-ai-not-configured");
  let lastError: unknown = null;
  for (const attempt of attempts) {
    try {
      return { text: await attempt.run(), provider: attempt.provider };
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("nurse-ai-provider-failed");
}
