"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { canMessage, getMyConversationIds, isParticipant } from "./scope";

function text(formData: FormData, key: string, max = 5000) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function validUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

/**
 * Open (or re-open) a conversation. The recipient select posts one value
 * per (user, course) option — "userId|courseId", courseId empty for
 * admin / academy conversations.
 *
 * Scope is validated server-side BEFORE any row is written, via the
 * can_message() RPC (shared-course / same-academy / admin rule). An
 * existing two-person conversation for the same course is reused, so
 * duplicate threads are not created by repeated submits.
 */
export async function createConversationAction(formData: FormData): Promise<never> {
  const user = await requireUser();
  const raw = text(formData, "recipient", 200);
  const [otherId = "", courseIdRaw = ""] = raw.split("|");
  const courseId = courseIdRaw || null;
  if (!validUuid(otherId) || otherId === user.id || (courseId !== null && !validUuid(courseId))) {
    redirect("/dashboard/messages?status=invalid");
  }

  const supabase = await createClient();
  if (!(await canMessage(supabase, otherId, courseId))) {
    redirect("/dashboard/messages?status=forbidden");
  }

  // Reuse an existing conversation with exactly these two participants
  // and the same course context (null course matches null course).
  const myIds = await getMyConversationIds(supabase, user.id);
  if (myIds.length > 0) {
    const [{ data: conversations }, { data: participantRows }] = await Promise.all([
      supabase.from("conversations").select("id,course_id").in("id", myIds).limit(500),
      supabase
        .from("conversation_participants")
        .select("conversation_id,user_id")
        .in("conversation_id", myIds)
        .limit(5000)
    ]);
    const participantsByConversation = new Map<string, string[]>();
    for (const row of participantRows ?? []) {
      const list = participantsByConversation.get(row.conversation_id as string) ?? [];
      list.push(row.user_id as string);
      participantsByConversation.set(row.conversation_id as string, list);
    }
    const pair = [user.id, otherId].sort();
    const existing = (conversations ?? []).find((conversation) => {
      if ((conversation.course_id as string | null) !== courseId) return false;
      const members = [...(participantsByConversation.get(conversation.id as string) ?? [])].sort();
      return members.length === 2 && members[0] === pair[0] && members[1] === pair[1];
    });
    if (existing) redirect(`/dashboard/messages/${existing.id as string}`);
  }

  const { data: conversation, error: conversationError } = await supabase
    .from("conversations")
    .insert({ course_id: courseId, created_by: user.id })
    .select("id")
    .single();
  if (conversationError || !conversation) redirect("/dashboard/messages?status=error");

  const { error: participantsError } = await supabase.from("conversation_participants").insert([
    { conversation_id: conversation.id, user_id: user.id },
    { conversation_id: conversation.id, user_id: otherId }
  ]);
  if (participantsError) redirect("/dashboard/messages?status=error");

  revalidatePath("/dashboard/messages");
  redirect(`/dashboard/messages/${conversation.id as string}`);
}

/**
 * Send a message into a conversation. Participation is verified
 * server-side on EVERY write (own participant row + RLS on the insert:
 * sender must be a participant and sender_id must be the caller).
 * The body is trimmed and capped at 5000 chars (the DB check enforces
 * 1–5000 as well). Returns a plain result so the thread component can
 * show an honest error without losing the typed text.
 */
export async function sendMessageAction(formData: FormData): Promise<{ ok: boolean; message?: string }> {
  const user = await requireUser();
  const conversationId = text(formData, "conversation_id", 80);
  const body = text(formData, "body", 5000);
  if (!validUuid(conversationId)) return { ok: false, message: "Invalid conversation." };
  if (!body) return { ok: false, message: "Write a message first." };

  const supabase = await createClient();
  if (!(await isParticipant(supabase, user.id, conversationId))) {
    return { ok: false, message: "You are not a participant in this conversation." };
  }

  const { error } = await supabase.from("messages").insert({
    conversation_id: conversationId,
    sender_id: user.id,
    body
  });
  if (error) return { ok: false, message: "The message could not be sent. Please try again." };

  revalidatePath(`/dashboard/messages/${conversationId}`);
  revalidatePath("/dashboard/messages");
  return { ok: true };
}
