"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { PREVIEW_COOKIE, PREVIEW_LABEL_COOKIE } from "@/lib/role-preview";

/**
 * End a role preview and return to the admin panel. Any signed-in user
 * may clear their own preview cookie — no role check here on purpose:
 * while previewing as a student the admin's effective roles are
 * narrowed, so an admin-role check would wrongly refuse the exit.
 * Deleting the cookie restores the account's real roles on the next
 * request, so /admin opens normally again.
 */
export async function exitRolePreviewAction(): Promise<never> {
  await getCurrentUser();
  const store = await cookies();
  store.delete(PREVIEW_COOKIE);
  store.delete(PREVIEW_LABEL_COOKIE);
  redirect("/admin");
}
