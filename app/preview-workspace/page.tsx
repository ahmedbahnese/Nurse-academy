import type { Metadata } from "next";
import { PageHero } from "@/components/page-hero";
import { WorkspacePreview } from "@/components/workspace-preview";
import { createSeoMetadata } from "@/lib/seo";

export const metadata: Metadata = createSeoMetadata({
  title: "معاينة مساحة العمل التعليمية",
  description: "شاهد تصورًا تجريبيًا لواجهة الأكاديمية والأدوار في Nurse Academy. لا تعرض هذه الصفحة حسابات أو صلاحيات أو بيانات محفوظة.",
  path: "/preview-workspace",
  keywords: ["مساحة عمل تعليمية", "معاينة واجهة", "أدوار المنصة"],
  index: false,
  follow: true
});

export default function PreviewWorkspacePage() {
  return <><PageHero title={{ ar: "مساحة عمل تجريبية", en: "Sample workspace" }} description={{ ar: "تصور واجهة لتعدد الأدوار والأكاديميات، دون مصادقة أو بيانات محفوظة.", en: "A UI concept for multiple roles and academies, without authentication or stored data." }} /><WorkspacePreview /></>;
}
