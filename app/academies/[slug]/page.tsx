import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { courses, academies, getAcademy } from "@/lib/demo-data";
import { PageHero } from "@/components/page-hero";
import { ProfileDetails } from "@/components/profile-details";

type PageProps = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return academies.map((academy) => ({ slug: academy.slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const academy = getAcademy(slug);
  if (!academy) return { title: "الأكاديمية غير موجودة", robots: { index: false, follow: false } };
  return { title: academy.name.ar, description: academy.description.ar };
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
      <ProfileDetails
        kind="academy"
        description={academy.description}
        focus={academy.focus}
        courses={related}
      />
    </>
  );
}
