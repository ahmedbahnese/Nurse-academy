import type { Metadata } from "next";
import Link from "next/link";
import { MediaMigrationPanel } from "@/components/media-migration-panel";
import { requireRole } from "@/lib/auth";
import { createPrivateMetadata } from "@/lib/seo";

export const metadata: Metadata = createPrivateMetadata({
  title: "نقل الوسائط إلى B2",
  description: "نسخ ملفات الدورات من Supabase إلى Backblaze B2 والتحقق منها — للمسؤولين فقط.",
  path: "/admin/media-migration",
});
export const dynamic = "force-dynamic";

/**
 * Batch 32 — one-time media migration page (admin only). The copy itself
 * runs server-side in chunks via /api/admin/media-migration; this page
 * only shows status/progress and the start/verify controls.
 */
export default async function MediaMigrationPage() {
  const user = await requireRole("admin");
  const ar = user.preferredLanguage !== "en";
  return (
    <main className="b26-page" dir={ar ? "rtl" : "ltr"}>
      <div className="b26-shell">
        <div className="b26-heading">
          <div>
            <span className="section-kicker">{ar ? "إدارة المنصة" : "PLATFORM ADMIN"}</span>
            <h1>{ar ? "نقل الوسائط إلى B2" : "Media migration to B2"}</h1>
            <p>
              {ar
                ? "نسخ كل ملفات الدورات (فيديوهات وصور قوائم الأداء) من Supabase إلى باكت B2 الخاص بالأكاديمية، على دفعات قابلة للاستكمال، مع تحقق بالعدد والحجم. المصدر ما بيتمسحش."
                : "Copy every course file (videos and checklist images) from Supabase to the academy's private B2 bucket, in resumable batches, verified by count and size. The source is never deleted."}
            </p>
          </div>
          <Link className="button button-secondary button-small b26-back" href="/admin/control">
            {ar ? "لوحة التحكم" : "Control hub"}
          </Link>
        </div>
        <MediaMigrationPanel ar={ar} />
      </div>
    </main>
  );
}
