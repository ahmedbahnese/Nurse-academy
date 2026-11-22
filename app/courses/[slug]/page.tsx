import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { courses, getCourse } from "@/lib/demo-data";
import { CourseDetailView } from "@/components/course-detail-view";
import { ManagedCourseDetail } from "@/components/managed-course-detail";
import { createClient } from "@/lib/supabase/server";
import type { ManagedCourse } from "@/lib/supabase/types";

type PageProps = { params: Promise<{ slug: string }> };
export const dynamic = "force-dynamic";

async function getPublishedCourse(slug: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("courses").select("id,title_ar,title_en,slug,description_ar,description_en,category_ar,category_en,level_ar,level_en,status,created_at,updated_at").eq("slug", slug).eq("status", "published").maybeSingle();
  return data as ManagedCourse | null;
}

export function generateStaticParams() {
  return courses.map((course) => ({ slug: course.slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const managed = await getPublishedCourse(slug);
  if (managed) return { title: `${managed.title_ar} | Nurse Academy`, description: managed.description_ar || managed.description_en };
  const course = getCourse(slug);
  if (!course) return { title: "الدورة غير موجودة", robots: { index: false, follow: false } };
  return { title: course.title.ar, description: course.description.ar };
}

export default async function CoursePage({ params }: PageProps) {
  const { slug } = await params;
  const managed = await getPublishedCourse(slug);
  if (managed) return <ManagedCourseDetail course={managed} />;
  const course = getCourse(slug);
  if (!course) notFound();
  return <CourseDetailView course={course} />;
}
