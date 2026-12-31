import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  askNurseAi,
  cairoDayStartIso,
  emergencyReply,
  getNurseAiConfig,
  isEmergencyMessage,
  isNurseAiEnabled,
  type NurseAiTurn,
} from "@/lib/nurse-ai";
import { createRateLimiter } from "@/lib/free-tier";
import { globalAiAnswersToday } from "@/lib/free-tier-server";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

// Burst guard: 6 messages/minute/user (in-memory per instance). The
// hard daily caps below are counted from the database.
const burstLimiter = createRateLimiter(6, 60 * 1000);

/**
 * POST /api/nurse-ai/chat — Nurse AI learning assistant (Batch 33).
 *
 * Auth required. Honest states:
 *   - No provider key configured -> 503 { error: "not-configured" } and
 *     the page shows the disconnected state; nothing is fabricated.
 *   - Emergency wording -> immediate 123 reply, before quota/providers.
 *   - Daily quota (NURSE_AI_DAILY_LIMIT, default 20 answers/user/day,
 *     Africa/Cairo day) counted from the user's own ai_messages
 *     assistant rows; only successful answers are stored, so failures
 *     never consume quota. Over quota -> 429 { error: "quota" }.
 *   - All providers fail -> 502 { error: "provider-failed" }.
 *
 * Body: { message: string, history?: {role, content}[] } (last 6 turns).
 * Successful exchanges are stored in ai_conversations/ai_messages under
 * the user's own RLS rows (provider recorded honestly).
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  const input = (body ?? {}) as Record<string, unknown>;
  const message = typeof input.message === "string" ? input.message.trim().slice(0, 2000) : "";
  if (!message) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const history: NurseAiTurn[] = (Array.isArray(input.history) ? input.history : [])
    .filter(
      (turn): turn is NurseAiTurn =>
        Boolean(turn) &&
        typeof turn === "object" &&
        ((turn as NurseAiTurn).role === "user" || (turn as NurseAiTurn).role === "assistant") &&
        typeof (turn as NurseAiTurn).content === "string"
    )
    .slice(-6)
    .map((turn) => ({ role: turn.role, content: turn.content.slice(0, 2000) }));

  // Emergency first: no quota, no provider, immediate 123 guidance.
  if (isEmergencyMessage(message)) {
    return NextResponse.json({ text: emergencyReply(user.preferredLanguage), provider: "emergency" });
  }

  if (!isNurseAiEnabled()) {
    return NextResponse.json({ error: "not-configured" }, { status: 503 });
  }
  if (burstLimiter.limited(user.id)) {
    return NextResponse.json({ error: "rate-limit" }, { status: 429 });
  }
  const config = getNurseAiConfig();
  const supabase = await createClient();

  // Daily quota from stored successful answers (own rows via RLS).
  const { data: conversations } = await supabase
    .from("ai_conversations")
    .select("id")
    .eq("user_id", user.id)
    .limit(500);
  const conversationIds = (conversations ?? []).map((row) => row.id);
  if (conversationIds.length) {
    const { count } = await supabase
      .from("ai_messages")
      .select("id", { count: "exact", head: true })
      .in("conversation_id", conversationIds)
      .eq("role", "assistant")
      .gte("created_at", cairoDayStartIso());
    if ((count ?? 0) >= config.dailyLimit) {
      return NextResponse.json({ error: "quota" }, { status: 429 });
    }
  }

  // Global daily cap across all users (Batch 36): counted exactly when
  // the service key is configured; when it is not, the per-user cap +
  // provider 429 handling still bound spend, and the admin card labels
  // the global number as unavailable rather than guessing.
  const globalToday = await globalAiAnswersToday(cairoDayStartIso());
  if (globalToday !== null && globalToday >= config.globalDailyLimit) {
    return NextResponse.json({ error: "quota" }, { status: 429 });
  }

  let answer;
  try {
    answer = await askNurseAi(history, message);
  } catch (error) {
    if (error instanceof Error && error.name === "NurseAiQuotaError") {
      return NextResponse.json({ error: "provider-quota" }, { status: 429 });
    }
    return NextResponse.json({ error: "provider-failed" }, { status: 502 });
  }

  // Store the successful exchange (quota + history). A storage failure
  // never hides a real answer already produced.
  const { data: conversation } = await supabase
    .from("ai_conversations")
    .insert({ user_id: user.id, title: message.slice(0, 80), provider: answer.provider })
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
