import { NextResponse } from "next/server";
import { requireCourseManager } from "@/lib/auth";
import { translateText, detectLanguage, type Language } from "@/lib/translate";

export const dynamic = "force-dynamic";

/**
 * POST /api/translate — translate a short text for the lesson editor's
 * "ترجمة تلقائية" button. Course-manager only, server-side providers
 * only (MyMemory + Google gtx, both free), 5000-char cap per call.
 * Returns 502 with an honest message when both providers fail — the
 * editor then tells the creator to type the other language manually.
 */
export async function POST(request: Request) {
  try {
    await requireCourseManager();
  } catch {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  const row = body as Record<string, unknown>;
  const text = typeof row.text === "string" ? row.text.trim() : "";
  const target = row.target === "ar" || row.target === "en" ? (row.target as Language) : null;
  if (!text || text.length > 5000 || !target) {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }
  const source = detectLanguage(text);
  if (!source || source === target) {
    return NextResponse.json({ translated: text, source: source ?? target, target }, { status: 200 });
  }
  try {
    const translated = await translateText(text, target);
    return NextResponse.json({ translated, source, target }, { status: 200 });
  } catch {
    return NextResponse.json({ error: "translation_unavailable" }, { status: 502 });
  }
}
