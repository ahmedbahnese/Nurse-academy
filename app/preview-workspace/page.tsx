import type { Metadata } from "next";
import { PageHero } from "@/components/page-hero";
import { WorkspacePreview } from "@/components/workspace-preview";

export const metadata: Metadata = {
  title: "مساحة عمل تجريبية",
  description: "معاينة واجهة الأكاديمية ومفاهيم الأدوار دون حسابات أو صلاحيات فعلية."
};

export default function PreviewWorkspacePage() {
  return <><PageHero title={{ ar: "مساحة عمل تجريبية", en: "Sample workspace" }} description={{ ar: "تصور واجهة لتعدد الأدوار والأكاديميات، دون مصادقة أو بيانات محفوظة.", en: "A UI concept for multiple roles and academies, without authentication or stored data." }} /><WorkspacePreview /></>;
}
