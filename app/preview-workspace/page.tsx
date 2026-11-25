import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { createSeoMetadata } from "@/lib/seo";

export const metadata: Metadata = createSeoMetadata({
  title: "المساحة غير متاحة",
  description: "لا توجد مساحة عمل منشورة بهذا المسار.",
  path: "/preview-workspace",
  index: false,
  follow: false,
  canonical: false,
  includeSocial: false
});

export default function PreviewWorkspacePage() {
  notFound();
}
