import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { courses, instructors, getInstructor } from "@/lib/demo-data";
import { PageHero } from "@/components/page-hero";
import { ProfileDetails } from "@/components/profile-details";
import { createSeoMetadata } from "@/lib/seo";

type PageProps = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return instructors.map((instructor) => ({ slug: instructor.slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const instructor = getInstructor(slug);
  const path = `/instructors/${slug}`;
  if (!instructor) {
    return createSeoMetadata({
      title: "المدرس غير موجود",
      description: "تعذر العثور على ملف المدرس المطلوب. عد إلى دليل المدرسين في Nurse Academy.",
      path,
      index: false,
      follow: false,
      canonical: false,
      includeSocial: false
    });
  }
  return createSeoMetadata({
    title: `ملف مدرس تمريض: ${instructor.name.ar}`,
    description: `${instructor.description.ar} الملف توضيحي ولا يثبت هوية أو مؤهلًا مهنيًا.`,
    path,
    keywords: ["مدرس تمريض تجريبي", instructor.specialty.ar, "تعليم صحي"],
    index: false,
    follow: true
  });
}

export default async function InstructorPage({ params }: PageProps) {
  const { slug } = await params;
  const instructor = getInstructor(slug);
  if (!instructor) notFound();

  return (
    <>
      <PageHero
        title={instructor.name}
        description={instructor.description}
        parent={{ href: "/instructors", ar: "المدرسون", en: "Instructors" }}
      />
      <ProfileDetails
        kind="instructor"
        description={instructor.description}
        focus={instructor.specialty}
        courses={courses.filter((course) => course.instructorSlug === instructor.slug)}
      />
    </>
  );
}
