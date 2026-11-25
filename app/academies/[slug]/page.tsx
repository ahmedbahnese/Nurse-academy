import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { createSeoMetadata } from "@/lib/seo";

type PageProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const path = `/academies/${slug}`;
  return createSeoMetadata({
    title: "الأكاديمية غير موجودة",
    description: "لا يوجد ملف أكاديمية عام منشور بهذا الرابط.",
    path,
    index: false,
    follow: false,
    canonical: false,
    includeSocial: false
  });
}

export default function AcademyPage() {
  notFound();
}
