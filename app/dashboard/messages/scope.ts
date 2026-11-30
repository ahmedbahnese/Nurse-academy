import type { SupabaseClient } from "@supabase/supabase-js";
import type { AppRole } from "@/lib/auth";

/**
 * Internal-messages scope helpers.
 *
 * Scope rule (enforced in SQL by the staged migration
 * 20261130020000_messages.sql — functions can_message /
 * get_messageable_users / get_conversation_peers): a conversation may be
 * opened when the requester is a student enrolled in course X and the
 * other party teaches X (or the reverse), or both are staff of the same
 * academy, or an admin is involved. The helpers below call those RPCs
 * server-side; they never decide scope from client input.
 *
 * Why RPCs: profiles_read_self_or_admin + user_roles_read_self_or_admin
 * (20261121071231) let a non-admin read ONLY their own profile/role rows,
 * so the app cannot resolve another user's display name or roles through
 * the API. The SECURITY DEFINER RPCs return only ids + display names +
 * course titles — never emails.
 *
 * Participation (is the caller in THIS conversation?) is checked with
 * direct, RLS-readable queries on conversation_participants — a user can
 * always read their own participant rows — plus RLS as the backstop.
 * Every page load and every server action re-checks it.
 */

export type EligibleRecipient = {
  userId: string;
  displayName: string;
  roles: AppRole[];
  courseId: string | null;
  courseTitleAr: string | null;
  courseTitleEn: string | null;
};

export type ConversationPeer = {
  userId: string;
  displayName: string;
};

/** Scope gate for opening a conversation with `otherId` (optionally in a course). */
export async function canMessage(
  supabase: SupabaseClient,
  otherId: string,
  courseId: string | null
): Promise<boolean> {
  const { data, error } = await supabase.rpc("can_message", {
    p_other_id: otherId,
    p_course_id: courseId
  });
  if (error) {
    console.error("[messages] can_message RPC failed:", error.message);
    return false;
  }
  return data === true;
}

/** Users the signed-in user may open a conversation with (for the new-conversation form). */
export async function listEligibleRecipients(
  supabase: SupabaseClient
): Promise<EligibleRecipient[]> {
  const { data, error } = await supabase.rpc("get_messageable_users");
  if (error) {
    console.error("[messages] get_messageable_users RPC failed:", error.message);
    return [];
  }
  const rows = (data ?? []) as Array<{
    user_id: string;
    display_name: string;
    roles: string[] | null;
    course_id: string | null;
    course_title_ar: string | null;
    course_title_en: string | null;
  }>;
  const seen = new Set<string>();
  return rows
    .filter((row) => {
      const key = `${row.user_id}|${row.course_id ?? ""}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map((row) => ({
      userId: row.user_id,
      displayName: row.display_name || "",
      roles: (row.roles ?? []).filter((role): role is AppRole =>
        role === "student" || role === "teacher" || role === "admin"),
      courseId: row.course_id,
      courseTitleAr: row.course_title_ar,
      courseTitleEn: row.course_title_en
    }))
    .sort((a, b) => a.displayName.localeCompare(b.displayName, "ar"));
}

/** Display names of the OTHER participants of a conversation (empty when the caller is not in it). */
export async function getConversationPeers(
  supabase: SupabaseClient,
  conversationId: string
): Promise<ConversationPeer[]> {
  const { data, error } = await supabase.rpc("get_conversation_peers", {
    p_conversation_id: conversationId
  });
  if (error) {
    console.error("[messages] get_conversation_peers RPC failed:", error.message);
    return [];
  }
  return ((data ?? []) as Array<{ user_id: string; display_name: string }>).map((row) => ({
    userId: row.user_id,
    displayName: row.display_name || ""
  }));
}

/** Direct RLS-readable participation check: does the signed-in user have a participant row here? */
export async function isParticipant(
  supabase: SupabaseClient,
  userId: string,
  conversationId: string
): Promise<boolean> {
  const { data } = await supabase
    .from("conversation_participants")
    .select("conversation_id")
    .eq("conversation_id", conversationId)
    .eq("user_id", userId)
    .limit(1)
    .maybeSingle();
  return Boolean(data);
}

/** Conversation ids the signed-in user participates in (RLS-readable: own rows only). */
export async function getMyConversationIds(
  supabase: SupabaseClient,
  userId: string
): Promise<string[]> {
  const { data } = await supabase
    .from("conversation_participants")
    .select("conversation_id")
    .eq("user_id", userId)
    .limit(500);
  return (data ?? []).map((row) => row.conversation_id as string);
}
