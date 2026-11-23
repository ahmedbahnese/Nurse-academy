import type { Metadata } from "next";
import { NotFoundMessage } from "@/components/not-found-message";
import { createSeoMetadata } from "@/lib/seo";

export const metadata: Metadata = createSeoMetadata({
  title: "الصفحة غير موجودة",
  description: "تعذر العثور على الصفحة المطلوبة في Nurse Academy. تحقق من الرابط أو عد إلى كتالوج الدورات.",
  path: "/404",
  index: false,
  follow: false,
  canonical: false,
  includeSocial: false
});

export default function NotFound() {
  return <NotFoundMessage />;
}
