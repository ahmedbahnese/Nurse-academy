import { HomeContent } from "@/components/home-content";
import { createClient } from "@/lib/supabase/server";
import type { ManagedCourse } from "@/lib/supabase/types";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("courses")
    .select("id,title_ar,title_en,slug,description_ar,description_en,category_ar,category_en,level_ar,level_en,status,created_at,updated_at")
    .eq("status", "published")
    .order("created_at", { ascending: false })
    .limit(3);

  return <HomeContent managedCourses={(data ?? []) as ManagedCourse[]} coursesLoadError={Boolean(error)} />;
}
