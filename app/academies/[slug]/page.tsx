import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { PageHero } from "@/components/page-hero";
import { ProfileDetails } from "@/components/profile-details";
import { courses, academies, getAcademy } from "@/lib/demo-data";
import { createSeoMetadata } from "@/lib/seo";

type PageProps = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return academies.map((academy) => ({ slug: academy.slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const academy = getAcademy(slug);
  const path = `/academies/${slug}`;
  if (!academy) {
    return createSeoMetadata({
      title: "الأكاديمية غير موجودة",
      description: "تعذر العثور على الملف المطلوب. عد إلى دليل الأكاديميات في Nurse Academy.",
      path,
      index: false,
      follow: false,
      canonical: false,
      includeSocial: false
    });
  }

  return createSeoMetadata({
    title: `ملف تجريبي: ${academy.name.ar}`,
    description: `${academy.description.ar} هذه صفحة نموذجية لا تمثل أكاديمية أو اعتمادًا حقيقيًا.`,
    path,
    keywords: ["أكاديمية تمريض تجريبية", academy.focus.ar, "تعليم التمريض"],
    index: false,
    follow: true
  });
}

export default async function AcademyPage({ params }: PageProps) {
  const { slug } = await params;
  const academy = getAcademy(slug);
  if (!academy) notFound();

  const related = courses.filter((course) => course.academySlug === slug);
  return (
    <>
      <PageHero
        title={academy.name}
        description={academy.description}
        parent={{ href: "/academies", ar: "الأكاديميات", en: "Academies" }}
      />
      <ProfileDetails kind="academy" description={academy.description} focus={academy.focus} courses={related} />
    </>
  );
}
