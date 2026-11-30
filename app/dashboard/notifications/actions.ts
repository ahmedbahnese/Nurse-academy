"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

function text(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function validUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

/**
 * Mark one notification as read. Updates ONLY the signed-in user's own
 * rows: the UPDATE is scoped by id + user_id, and the
 * `notifications_self_manage` RLS policy (user_id = auth.uid()) enforces
 * the same bound even if the caller tampered with the id.
 * Returns a plain result (no redirect) so the client component can update
 * optimistically; the page revalidates so the server list refreshes.
 */
export async function markNotificationReadAction(
  formData: FormData
): Promise<{ ok: boolean; message?: string }> {
  const user = await requireUser();
  const notificationId = text(formData, "notification_id");
  if (!validUuid(notificationId)) return { ok: false, message: "Invalid notification." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", notificationId)
    .eq("user_id", user.id)
    .is("read_at", null);
  if (error) return { ok: false, message: "The notification could not be marked as read. Please try again." };
  revalidatePath("/dashboard/notifications");
  return { ok: true };
}

/** Mark every unread notification of the signed-in user as read. Same scoping as above. */
export async function markAllNotificationsReadAction(): Promise<{ ok: boolean; message?: string }> {
  const user = await requireUser();
  const supabase = await createClient();
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("user_id", user.id)
    .is("read_at", null);
  if (error) return { ok: false, message: "Notifications could not be marked as read. Please try again." };
  revalidatePath("/dashboard/notifications");
  return { ok: true };
}
