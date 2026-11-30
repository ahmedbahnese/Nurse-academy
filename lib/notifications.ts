import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Server-side notification producers.
 *
 * All writes go through the staged `notify_user()` RPC (migration
 * 20261130010000_fix_grade_tampering_and_notifications.sql), which is
 * SECURITY DEFINER and enforces its own caller checks (admin, the target
 * user themselves, or a manager of a course the target is enrolled in).
 * Direct inserts into public.notifications are blocked by RLS for
 * cross-user rows, so the RPC is the only producer path.
 *
 * IMPORTANT: notifyUser() NEVER throws. The RPC does not exist live yet
 * (it lands with the staged migration), and a notification failure must
 * never fail the primary action (enrollment, lesson publish, exam
 * submit). Callers await it, check `ok`, and carry on regardless; a
 * failure is logged server-side and surfaced in the UI only where the
 * caller explicitly chooses to.
 */

export type NotifyUserInput = {
  userId: string;
  titleAr: string;
  titleEn: string;
  bodyAr?: string;
  bodyEn?: string;
};

export type NotifyResult =
  | { ok: true; notificationId: string | null }
  | { ok: false; reason: string };

export async function notifyUser(
  supabase: SupabaseClient,
  input: NotifyUserInput
): Promise<NotifyResult> {
  try {
    const { data, error } = await supabase.rpc("notify_user", {
      p_user_id: input.userId,
      p_title_ar: input.titleAr,
      p_title_en: input.titleEn,
      p_body_ar: input.bodyAr ?? "",
      p_body_en: input.bodyEn ?? ""
    });
    if (error) {
      console.error("[notifications] notify_user RPC failed:", error.message);
      return { ok: false, reason: error.message };
    }
    return { ok: true, notificationId: typeof data === "string" ? data : null };
  } catch (err) {
    const reason = err instanceof Error ? err.message : "notify_user call failed";
    console.error("[notifications] notify_user threw:", reason);
    return { ok: false, reason };
  }
}

/**
 * Best-effort fan-out to many users (e.g. every student enrolled in a
 * course when a new lesson is published). Continues past individual
 * failures and reports how many succeeded; never throws.
 */
export async function notifyMany(
  supabase: SupabaseClient,
  userIds: string[],
  input: Omit<NotifyUserInput, "userId">
): Promise<{ attempted: number; succeeded: number; failed: number }> {
  let succeeded = 0;
  for (const userId of [...new Set(userIds)]) {
    const result = await notifyUser(supabase, { ...input, userId });
    if (result.ok) succeeded += 1;
  }
  return { attempted: new Set(userIds).size, succeeded, failed: new Set(userIds).size - succeeded };
}
