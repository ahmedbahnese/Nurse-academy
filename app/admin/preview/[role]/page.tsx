import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { requireAdminAccount } from "@/lib/auth";
import { parsePreviewRole, previewTargetPath, PREVIEW_COOKIE, PREVIEW_LABEL_COOKIE, PREVIEW_COOKIE_MAX_AGE_SECONDS } from "@/lib/role-preview";
import { createSeoMetadata } from "@/lib/seo";

export const metadata: Metadata = createSeoMetadata({
  title: "فتح المنصة بدور",
  description: "يفتح المدير لوحة الدور الحقيقية ببياناتها الحقيقية — طالب أو مدرس أو مدير أكاديمية.",
  path: "/admin/preview",
  index: false,
  follow: false
});
export const dynamic = "force-dynamic";

/**
 * Real "view as role" (Batch 11) — this page used to render a mock
 * dashboard with hardcoded module names and no data. Now it does the
 * real thing: it sets the admin's preview cookie (admin-only, 8 hours)
 * and redirects to that role's ACTUAL dashboard, where every page,
 * guard and action enforces the narrowed role (see lib/auth.ts).
 * The account stays the admin's own account — no impersonation.
 */
export default async function RolePreviewPage({ params }: { params: Promise<{ role: string }> }) {
  await requireAdminAccount();
  const { role } = await params;
  const previewRole = parsePreviewRole(role);
  if (!previewRole) notFound();
  const store = await cookies();
  const cookieOptions = {
    sameSite: "lax" as const,
    path: "/",
    maxAge: PREVIEW_COOKIE_MAX_AGE_SECONDS,
    secure: process.env.NODE_ENV === "production",
  };
  store.set(PREVIEW_COOKIE, previewRole, { ...cookieOptions, httpOnly: true });
  // Display-only mirror for the client-side banner (see lib/role-preview.ts):
  // same role, same expiry — the banner reads this one, enforcement reads the httpOnly one.
  store.set(PREVIEW_LABEL_COOKIE, previewRole, { ...cookieOptions, httpOnly: false });
  redirect(previewTargetPath(previewRole));
}
