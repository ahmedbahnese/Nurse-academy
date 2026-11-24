import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createSeoMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = createSeoMetadata({ title: "رقابة وحدات المنصة", description: "إحصائيات تشغيلية حقيقية لوحدات Nurse Academy المتصلة بقاعدة البيانات.", path: "/admin/platform", index: false, follow: false });

const modules = [
  ["exams", "الامتحانات", "exam_attempts"], ["assignments", "الواجبات", "assignment_submissions"], ["certificates", "الشهادات", "certificates"], ["notifications", "الإشعارات", "notifications"], ["opportunities", "الفرص", "opportunities"], ["cms_pages", "صفحات CMS", "cms_pages"], ["media_assets", "الوسائط", "media_assets"], ["ai_conversations", "محادثات Nurse AI", "ai_conversations"]
] as const;

export default async function PlatformAdminPage() {
  await requireRole("admin");
  const supabase = await createClient();
  const counts = await Promise.all(modules.map(async ([key]) => {
    const { count, error } = await supabase.from(key).select("id", { count: "exact", head: true });
    return [key, error ? null : count ?? 0] as const;
  }));
  const countMap = new Map(counts);
  return <main className="section"><div className="container platform-admin"><div className="platform-admin-header"><div><span className="eyebrow"><span className="eyebrow-dot" />SUPER ADMIN</span><h1>رقابة وحدات المنصة</h1><p>الأرقام التالية تُقرأ من Supabase الحالي فقط. لا توجد بيانات تجريبية أو تقديرات مخفية.</p></div><Link href="/admin" className="button button-secondary">العودة للإدارة</Link></div><div className="platform-card-grid">{modules.map(([key, label, related]) => <article className="platform-metric" key={key}><span>{label}</span><strong>{countMap.get(key) ?? "—"}</strong><small>{related === key ? "سجل" : `السجل المرتبط: ${related}`}</small></article>)}</div><div className="platform-state"><h2>الميزات المحمية</h2><p>الدفع والاشتراكات والعمولات غير مفعلة. Nurse AI محفوظ كسجل محادثات مع provider=disabled إلى أن يتم إعداد مزود وموافقة مستقلة على التكلفة والخصوصية.</p></div></div></main>;
}
