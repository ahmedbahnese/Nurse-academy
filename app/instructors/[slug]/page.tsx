import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { createSeoMetadata } from "@/lib/seo";

type PageProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const path = `/instructors/${slug}`;
  return createSeoMetadata({
    title: "المدرس غير موجود",
    description: "لا يوجد ملف مدرس عام منشور بهذا الرابط.",
    path,
    index: false,
    follow: false,
    canonical: false,
    includeSocial: false
  });
}

export default function InstructorPage() {
  notFound();
}
