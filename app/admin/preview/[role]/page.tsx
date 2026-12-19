import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAdminAccount } from "@/lib/auth";
import { parsePreviewRole, previewRoleLabel } from "@/lib/role-preview";
import { createSeoMetadata } from "@/lib/seo";
import { StartPreviewForm } from "./start-preview-form";

export const metadata: Metadata = createSeoMetadata({
  title: "فتح المنصة بدور",
  description: "يفتح المدير لوحة الدور الحقيقية ببياناتها الحقيقية — طالب أو مدرس أو مدير أكاديمية.",
  path: "/admin/preview",
  index: false,
  follow: false
});
export const dynamic = "force-dynamic";

/**
 * Real "view as role" (Batch 11) — clicking a role opens that role's
 * ACTUAL dashboard with REAL data: a preview cookie (admin-only,
 * 8 hours) narrows the admin's effective roles, so every page, guard
 * and action enforces the narrowed role (see lib/auth.ts). The account
 * stays the admin's own account — no impersonation.
 *
 * Batch 18: this page used to set the cookies itself during render,
 * which Next.js forbids and crashed the page. It now renders an
 * auto-submitting form; the Server Action sets the cookies and
 * redirects (see ../actions.ts). Same URL as before.
 */
export default async function RolePreviewPage({ params }: { params: Promise<{ role: string }> }) {
  await requireAdminAccount();
  const { role } = await params;
  const previewRole = parsePreviewRole(role);
  if (!previewRole) notFound();
  return (
    <section className="section section-tight">
      <div className="container">
        <div className="detail-card">
          <StartPreviewForm role={previewRole} label={previewRoleLabel(previewRole, "ar")} />
        </div>
      </div>
    </section>
  );
}
