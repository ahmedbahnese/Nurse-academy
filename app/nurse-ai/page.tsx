import type { Metadata } from "next";
import { NurseAiHub } from "@/components/nurse-ai-hub";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createSeoMetadata } from "@/lib/seo";

type PublishedCourse = { id: string; title_ar: string; title_en: string; slug: string; category_ar: string; category_en: string };

export const metadata: Metadata = createSeoMetadata({
  title: "مساعد Nurse AI للتعلّم",
  description: "مساحة خاصة لاستكشاف فرص موثقة والدورات المنشورة ومتابعة التعلّم.",
  path: "/nurse-ai",
  index: false,
  follow: false
});
export const dynamic = "force-dynamic";

export default async function NurseAiPage() {
  const user = await requireRole("student");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("courses")
    .select("id,title_ar,title_en,slug,category_ar,category_en")
    .eq("status", "published")
    .order("created_at", { ascending: false })
    .limit(30);
  return <NurseAiHub locale={user.preferredLanguage} courses={(data ?? []) as PublishedCourse[]} loadError={Boolean(error)} />;
}
