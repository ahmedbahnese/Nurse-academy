import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RolePreviewDashboard, type PreviewRole } from "@/components/role-preview-dashboard";
import { requireRole } from "@/lib/auth";
import { createSeoMetadata } from "@/lib/seo";

export const metadata: Metadata = createSeoMetadata({
  title: "معاينة واجهات الأدوار",
  description: "معاينة خاصة للقراءة فقط لواجهات Nurse Academy دون انتحال مستخدم أو صلاحية.",
  path: "/admin/preview",
  index: false,
  follow: false
});
export const dynamic = "force-dynamic";

const allowedRoles: PreviewRole[] = ["student", "academy-manager", "academy-instructor", "independent-instructor"];

export default async function RolePreviewPage({ params }: { params: Promise<{ role: string }> }) {
  const admin = await requireRole("admin");
  const { role } = await params;
  if (!allowedRoles.includes(role as PreviewRole)) notFound();
  return <RolePreviewDashboard role={role as PreviewRole} locale={admin.preferredLanguage} />;
}
