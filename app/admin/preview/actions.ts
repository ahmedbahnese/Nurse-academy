"use server";

import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser, requireAdminAccount } from "@/lib/auth";
import {
  parsePreviewRole,
  previewTargetPath,
  PREVIEW_COOKIE,
  PREVIEW_LABEL_COOKIE,
  PREVIEW_COOKIE_MAX_AGE_SECONDS
} from "@/lib/role-preview";

/**
 * Start a role preview (Batch 18 fix). The preview page used to set
 * these cookies during Server Component render, which Next.js forbids
 * ("Cookies can only be modified in a Server Action or Route Handler")
 * — /admin/preview/student crashed with a client-side exception.
 * Cookies are now set here, in a Server Action, then we redirect to
 * that role's real dashboard. The guard is the raw admin check, so an
 * admin already previewing one role can switch to another.
 */
export async function startRolePreviewAction(formData: FormData): Promise<never> {
  await requireAdminAccount();
  const previewRole = parsePreviewRole(String(formData.get("role") ?? ""));
  if (!previewRole) notFound();
  const store = await cookies();
  const cookieOptions = {
    sameSite: "lax" as const,
    path: "/",
    maxAge: PREVIEW_COOKIE_MAX_AGE_SECONDS,
    secure: process.env.NODE_ENV === "production"
  };
  store.set(PREVIEW_COOKIE, previewRole, { ...cookieOptions, httpOnly: true });
  // Display-only mirror for the client-side banner (see lib/role-preview.ts):
  // same role, same expiry — the banner reads this one, enforcement reads the httpOnly one.
  store.set(PREVIEW_LABEL_COOKIE, previewRole, { ...cookieOptions, httpOnly: false });
  redirect(previewTargetPath(previewRole));
}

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
