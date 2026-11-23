import type { MetadataRoute } from "next";
import { createClient } from "@/lib/supabase/server";
import { SITE_URL } from "@/lib/seo";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 500;
const MAX_COURSES = 50_000;

type PublishedCourse = { slug: string; updated_at: string | null };

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries: MetadataRoute.Sitemap = [
    { url: SITE_URL, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}/catalog`, changeFrequency: "daily", priority: 0.9 }
  ];

  try {
    const supabase = await createClient();
    const courses: PublishedCourse[] = [];

    for (let offset = 0; offset < MAX_COURSES; offset += PAGE_SIZE) {
      const { data, error } = await supabase
        .from("courses")
        .select("slug,updated_at")
        .eq("status", "published")
        .order("slug", { ascending: true })
        .range(offset, offset + PAGE_SIZE - 1);

      if (error) {
        console.error("Unable to read published courses for the sitemap:", error.message);
        break;
      }

      const page = (data ?? []) as PublishedCourse[];
      courses.push(...page);
      if (page.length < PAGE_SIZE) break;
    }

    for (const course of courses) {
      if (!course.slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(course.slug)) continue;
      const entry: MetadataRoute.Sitemap[number] = {
        url: `${SITE_URL}/courses/${course.slug}`,
        changeFrequency: "monthly",
        priority: 0.7
      };
      if (course.updated_at) {
        const lastModified = new Date(course.updated_at);
        if (!Number.isNaN(lastModified.getTime())) entry.lastModified = lastModified;
      }
      entries.push(entry);
    }
  } catch (error) {
    console.error("Unable to build the complete course sitemap:", error instanceof Error ? error.message : "unknown error");
  }

  return entries;
}
