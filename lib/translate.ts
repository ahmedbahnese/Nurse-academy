// Automatic translation — write once, the other language is filled in.
//
// Free providers only, server-side only (never from the browser, so no
// API quota or key is exposed and the caller's IP is the server's):
//   1. MyMemory (api.mymemory.translated.net) — documented free API, no
//      key needed for light use. Its anonymous quota is small, so a
//      "you used all available free translations" reply is treated as a
//      failure, not as a translation.
//   2. Google's keyless gtx endpoint as fallback.
// If both fail, the caller keeps the other language empty and says so
// honestly ("الترجمة التلقائية لم تنجح — اكتبها يدويًا"). A failed
// translation NEVER blocks a lesson/course save and NEVER fabricates
// text (no copying the source into the target language).

export type Language = "ar" | "en";

const ARABIC = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/;
const LATIN = /[A-Za-z]/;
const CHUNK_MAX = 450;
const REQUEST_TIMEOUT_MS = 6000;

export function detectLanguage(text: string): Language | null {
  if (ARABIC.test(text)) return "ar";
  if (LATIN.test(text)) return "en";
  return null;
}

function splitIntoChunks(text: string): string[] {
  const chunks: string[] = [];
  // Split on sentence ends and line breaks first, then pack sentences
  // into chunks under the limit so the provider never sees a long query.
  const sentences = text.split(/(?<=[.!؟\n])\s+/).map((part) => part.trim()).filter(Boolean);
  let current = "";
  for (const sentence of sentences) {
    if (sentence.length > CHUNK_MAX) {
      if (current) { chunks.push(current); current = ""; }
      for (let i = 0; i < sentence.length; i += CHUNK_MAX) chunks.push(sentence.slice(i, i + CHUNK_MAX));
      continue;
    }
    if (current && current.length + 1 + sentence.length > CHUNK_MAX) {
      chunks.push(current);
      current = sentence;
    } else {
      current = current ? `${current} ${sentence}` : sentence;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

async function fetchWithTimeout(url: string, fetchImpl: typeof fetch): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetchImpl(url, { signal: controller.signal, headers: { Accept: "application/json" } });
  } finally {
    clearTimeout(timer);
  }
}

function myMemoryFailed(text: string): boolean {
  const upper = text.toUpperCase();
  return upper.includes("QUERY LENGTH LIMIT EXCEEDED") || upper.includes("YOU USED ALL AVAILABLE FREE TRANSLATIONS") || upper.includes("MYMEMORY WARNING");
}

async function translateViaMyMemory(chunk: string, from: Language, to: Language, fetchImpl: typeof fetch): Promise<string> {
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(chunk)}&langpair=${from}|${to}`;
  const response = await fetchWithTimeout(url, fetchImpl);
  if (!response.ok) throw new Error(`MyMemory HTTP ${response.status}`);
  const body = (await response.json()) as { responseData?: { translatedText?: string }; responseStatus?: number };
  const translated = body.responseData?.translatedText?.trim() ?? "";
  if (body.responseStatus !== 200 || !translated || myMemoryFailed(translated)) throw new Error("MyMemory refused or returned no translation");
  return translated;
}

async function translateViaGoogle(chunk: string, from: Language, to: Language, fetchImpl: typeof fetch): Promise<string> {
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${from}&tl=${to}&dt=t&q=${encodeURIComponent(chunk)}`;
  const response = await fetchWithTimeout(url, fetchImpl);
  if (!response.ok) throw new Error(`Google gtx HTTP ${response.status}`);
  const body = (await response.json()) as Array<Array<[string, string]>>;
  const translated = (Array.isArray(body) ? body[0] ?? [] : []).map((part) => part[0] ?? "").join("").trim();
  if (!translated) throw new Error("Google gtx returned no translation");
  return translated;
}

async function translateChunk(chunk: string, from: Language, to: Language, fetchImpl: typeof fetch): Promise<string> {
  try {
    return await translateViaMyMemory(chunk, from, to, fetchImpl);
  } catch {
    return translateViaGoogle(chunk, from, to, fetchImpl);
  }
}

/** Translate plain text into `to`. Throws when both free providers fail. */
export async function translateText(text: string, to: Language, fetchImpl: typeof fetch = fetch): Promise<string> {
  const value = text.trim();
  if (!value) return "";
  const from = detectLanguage(value);
  if (!from) return value; // Numbers/symbols only — nothing to translate.
  if (from === to) return value;
  const chunks = splitIntoChunks(value);
  const translated: string[] = [];
  for (const chunk of chunks) {
    const chunkFrom = detectLanguage(chunk) ?? from;
    if (chunkFrom === to) { translated.push(chunk); continue; }
    translated.push(await translateChunk(chunk, chunkFrom, to, fetchImpl));
  }
  return translated.join(" ");
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/**
 * Translate lesson HTML into the other language. Formatting is NOT
 * preserved: the result is plain paragraphs, because translating HTML
 * node-by-node would risk breaking tags. The caller must tell the
 * creator the translation is automatic and formatting was simplified.
 */
export async function translateHtmlToParagraphs(html: string, to: Language, fetchImpl: typeof fetch = fetch): Promise<string> {
  const plain = html
    .replace(/<(p|h[1-6]|li|blockquote|div|tr)[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">");
  const paragraphs = plain.split(/\n+/).map((part) => part.trim()).filter(Boolean);
  if (!paragraphs.length) return "";
  const translated: string[] = [];
  for (const paragraph of paragraphs) {
    translated.push(`<p>${escapeHtml(await translateText(paragraph, to, fetchImpl))}</p>`);
  }
  return translated.join("\n");
}

export type AutoFillResult = { ar: string; en: string; translated: "ar-to-en" | "en-to-ar" | null; failed: boolean };

/**
 * Fill the empty side of a bilingual pair by translating the filled one.
 * Never throws: on failure it returns the original values with
 * failed: true so the caller can say so honestly.
 */
export async function autoFillBilingual(ar: string, en: string, fetchImpl: typeof fetch = fetch): Promise<AutoFillResult> {
  const a = ar.trim();
  const e = en.trim();
  if (a && e) return { ar: a, en: e, translated: null, failed: false };
  if (a && !e) {
    try {
      return { ar: a, en: await translateText(a, "en", fetchImpl), translated: "ar-to-en", failed: false };
    } catch {
      return { ar: a, en: "", translated: null, failed: true };
    }
  }
  if (e && !a) {
    try {
      return { ar: await translateText(e, "ar", fetchImpl), en: e, translated: "en-to-ar", failed: false };
    } catch {
      return { ar: "", en: e, translated: null, failed: true };
    }
  }
  return { ar: "", en: "", translated: null, failed: false };
}

/** Same as autoFillBilingual but for sanitized lesson HTML content. */
export async function autoFillBilingualHtml(ar: string, en: string, fetchImpl: typeof fetch = fetch): Promise<AutoFillResult> {
  const a = ar.trim();
  const e = en.trim();
  if (a && e) return { ar: a, en: e, translated: null, failed: false };
  if (a && !e) {
    try {
      return { ar: a, en: await translateHtmlToParagraphs(a, "en", fetchImpl), translated: "ar-to-en", failed: false };
    } catch {
      return { ar: a, en: "", translated: null, failed: true };
    }
  }
  if (e && !a) {
    try {
      return { ar: await translateHtmlToParagraphs(e, "ar", fetchImpl), en: e, translated: "en-to-ar", failed: false };
    } catch {
      return { ar: "", en: e, translated: null, failed: true };
    }
  }
  return { ar: "", en: "", translated: null, failed: false };
}
