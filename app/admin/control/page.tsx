import type { Metadata } from "next";
import Link from "next/link";
import { AdminControlHub } from "@/components/admin-control-hub";
import { FreeTierUsageCard } from "@/components/free-tier-usage";
import { isB2MediaEnabled } from "@/lib/b2-storage";
import { getFreeTierConfig, storageBudgetFor } from "@/lib/free-tier";
import { estimateStorageBytes, globalAiAnswersToday } from "@/lib/free-tier-server";
import { cairoDayStartIso } from "@/lib/nurse-ai";
import { requireRole } from "@/lib/auth";
import { createPrivateMetadata } from "@/lib/seo";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = createPrivateMetadata({
  title: "لوحة التحكم الكاملة",
  description: "كل أدوات إدارة Nurse Academy في مكان واحد — للمسؤولين فقط.",
  path: "/admin/control"
});
export const dynamic = "force-dynamic";

/**
 * Batch 26 — one hub for everything an admin can control. Counts are
 * real head-counts; any failed query yields null (shown as "—"), never
 * a fabricated zero. The card inventory lives in lib/admin-hub.ts and
 * is route-checked by tests/admin-hub.test.ts.
 */
export default async function AdminControlPage() {
  const user = await requireRole("admin");
  const ar = user.preferredLanguage !== "en";
  const supabase = await createClient();

  const countOf = (result: { count: number | null; error: unknown }) => (result.error ? null : result.count ?? 0);
  const [usersR, publishedR, academiesR, cmsR, mediaR, oppR, certR, contactR, modulesR] = await Promise.all([
    supabase.from("profiles").select("id", { count: "exact", head: true }),
    supabase.from("courses").select("id", { count: "exact", head: true }).eq("status", "published"),
    supabase.from("academies").select("id", { count: "exact", head: true }),
    supabase.from("cms_pages").select("id", { count: "exact", head: true }),
    supabase.from("media_assets").select("id", { count: "exact", head: true }),
    supabase.from("opportunities").select("id", { count: "exact", head: true }),
    supabase.from("certificates").select("id", { count: "exact", head: true }).is("revoked_at", null),
    supabase.from("contact_messages").select("id", { count: "exact", head: true }).eq("status", "new"),
    supabase.from("platform_modules").select("key", { count: "exact", head: true }).eq("enabled", true)
  ]);
  const [users, publishedCourses, academies, cmsPages, mediaAssets, opportunities, certificates, newContactMessages, enabledModules] =
    [usersR, publishedR, academiesR, cmsR, mediaR, oppR, certR, contactR, modulesR].map(countOf);

  const counts: Record<string, number | null> = {
    users,
    publishedCourses,
    academies,
    cmsPages,
    mediaAssets,
    opportunities,
    certificates,
    newContactMessages,
    enabledModules
  };

  const freeTierConfig = getFreeTierConfig();
  const b2Enabled = isB2MediaEnabled();
  const [storageEstimate, aiToday] = await Promise.all([
    estimateStorageBytes(supabase),
    globalAiAnswersToday(cairoDayStartIso()),
  ]);

  return (
    <main className="b26-page" dir={ar ? "rtl" : "ltr"}>
      <div className="b26-shell b26-shell-wide">
        <div className="b26-heading">
          <div>
            <span className="section-kicker">{ar ? "إدارة المنصة" : "PLATFORM ADMIN"}</span>
            <h1>{ar ? "لوحة التحكم الكاملة" : "Complete control hub"}</h1>
            <p>
              {ar
                ? "كل ما يمكن التحكم فيه في الموقع من مكان واحد: المحتوى، المستخدمون والأدوار، الدورات والأكاديميات، الوحدات، الرسائل، والمعاينة بالأدوار. الأرقام على البطاقات حقيقية من قاعدة البيانات."
                : "Everything controllable on the site in one place: content, users and roles, courses and academies, modules, messages, and role preview. Card numbers are real database counts."}
            </p>
          </div>
          <Link className="button button-secondary button-small b26-back" href="/admin">
            {ar ? "لوحة الإدارة" : "Admin panel"}
          </Link>
        </div>
        <AdminControlHub counts={counts} />
        <FreeTierUsageCard
          ar={ar}
          config={freeTierConfig}
          b2Enabled={b2Enabled}
          storage={storageEstimate}
          storageBudgetBytes={storageBudgetFor(b2Enabled, freeTierConfig)}
          users={users}
          aiToday={aiToday}
        />
      </div>
    </main>
  );
}
