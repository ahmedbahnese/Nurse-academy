import type { Metadata } from "next";
import Link from "next/link";
import MediaManager from "@/components/media-manager";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createSeoMetadata } from "@/lib/seo";
import type { MediaAsset } from "@/lib/supabase/types";
import styles from "./media.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = createSeoMetadata({
  title: "مدير الوسائط",
  description: "رفع ملفات الوسائط وإدارتها في التخزين الخاص لـ Nurse Academy؛ للمسؤولين فقط.",
  path: "/admin/media",
  index: false,
  follow: false
});

export default async function MediaAdminPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const currentUser = await requireRole("admin");
  const ar = currentUser.preferredLanguage !== "en";
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("media_assets")
    .select("id,owner_id,academy_id,course_id,storage_path,file_name,mime_type,byte_size,is_private,created_at")
    .order("created_at", { ascending: false })
    .limit(200);
  const assets = (data ?? []) as MediaAsset[];
  const params = await searchParams;

  return (
    <main className="section">
      <div className="container">
        <div className={styles.header}>
          <div>
            <span className="eyebrow">
              <span className="eyebrow-dot" />
              {ar ? "إدارة المحتوى" : "CONTENT MANAGEMENT"}
            </span>
            <h1>مدير الوسائط</h1>
            <p>
              ملفات حقيقية من قاعدة البيانات فقط — تُرفع إلى حزمة التخزين الخاصة ‎course-resources‎ وتُسلَّم بروابط موقّتة قصيرة الصلاحية. لا توجد ملفات تجريبية هنا.
              {assets.length > 0 && ` عدد الملفات: ${assets.length}.`}
            </p>
          </div>
          <div className={styles.headerActions}>
            <Link href="/admin/cms" className="button button-secondary">
              صفحات المحتوى
            </Link>
            <Link href="/admin" className="button button-secondary">
              العودة للإدارة
            </Link>
          </div>
        </div>
        {error && (
          <p className="form-message" role="alert">
            تعذر تحميل ملفات الوسائط من قاعدة البيانات. أعد المحاولة لاحقًا.
          </p>
        )}
        <MediaManager assets={assets} status={params.status} ar={ar} />
      </div>
    </main>
  );
}
