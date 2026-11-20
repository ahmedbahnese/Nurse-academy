import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { courses, instructors, getInstructor } from "@/lib/demo-data";
import { PageHero } from "@/components/page-hero";
import { ProfileDetails } from "@/components/profile-details";

type PageProps = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return instructors.map((instructor) => ({ slug: instructor.slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const instructor = getInstructor(slug);
  if (!instructor) return { title: "المدرس غير موجود", robots: { index: false, follow: false } };
  return { title: instructor.name.ar, description: instructor.description.ar };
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
