import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createSeoMetadata } from "@/lib/seo";
import { AdminPlatformModules, type PlatformModuleRow } from "@/components/admin-platform-modules";
import styles from "@/components/admin-platform.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = createSeoMetadata({ title: "رقابة وحدات المنصة", description: "إحصائيات تشغيلية حقيقية لوحدات Nurse Academy المتصلة بقاعدة البيانات.", path: "/admin/platform", index: false, follow: false });

const modules = [
  ["exams", "الامتحانات", "exam_attempts"], ["assignments", "الواجبات", "assignment_submissions"], ["certificates", "الشهادات", "certificates"], ["notifications", "الإشعارات", "notifications"], ["opportunities", "الفرص", "opportunities"], ["cms_pages", "صفحات CMS", "cms_pages"], ["media_assets", "الوسائط", "media_assets"], ["ai_conversations", "محادثات Nurse AI", "ai_conversations"]
] as const;

// Module keys seeded by 20261130050000_platform_modules.sql (config only).
const MODULE_LABELS: Array<{ key: string; label: string }> = [
  { key: "courses", label: "الدورات" }, { key: "exams", label: "الامتحانات" }, { key: "assignments", label: "الواجبات" },
  { key: "certificates", label: "الشهادات" }, { key: "opportunities", label: "الفرص" }, { key: "cms", label: "صفحات CMS" },
  { key: "media", label: "الوسائط" }, { key: "messages", label: "الرسائل" }, { key: "notifications", label: "الإشعارات" },
  { key: "nurse_ai", label: "Nurse AI" }
];

// audit_events has no CREATE TABLE in Git (built live, outside Git), so
// its columns are unknown here — read every field defensively and never
// assume a column exists.
function pickText(row: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    const value = row[key];
    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number") return String(value);
  }
  return null;
}

function pickDetail(row: Record<string, unknown>): string | null {
  for (const key of ["details", "metadata", "payload", "description", "detail"]) {
    const value = row[key];
    if (typeof value === "string" && value.trim()) return value.trim().slice(0, 240);
    if (value && typeof value === "object") {
      try {
        return JSON.stringify(value).slice(0, 240);
      } catch {
        return null;
      }
    }
  }
  return null;
}

function formatAuditTime(value: unknown): string {
  if (typeof value !== "string" || !value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("ar-EG", { timeZone: "Africa/Cairo", dateStyle: "medium", timeStyle: "short" });
}

export default async function PlatformAdminPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await requireRole("admin");
  const supabase = await createClient();
  const params = await searchParams;
  const counts = await Promise.all(modules.map(async ([key]) => {
    const { count, error } = await supabase.from(key).select("id", { count: "exact", head: true });
    return [key, error ? null : count ?? 0] as const;
  }));
  const countMap = new Map(counts);
  const [
    { count: usersCount, error: usersError },
    { count: academiesCount, error: academiesError },
    { data: courseRows, error: coursesError },
    { data: roleRows, error: rolesError },
    { data: moduleRows, error: modulesError }
  ] = await Promise.all([
    supabase.from("profiles").select("id", { count: "exact", head: true }),
    supabase.from("academies").select("id", { count: "exact", head: true }),
    supabase.from("courses").select("id,status,category_ar,category_en").order("updated_at", { ascending: false }).limit(5000),
    supabase.from("user_roles").select("user_id,role").limit(5000),
    supabase.from("platform_modules").select("key,enabled")
  ]);
  // Audit log: real read of audit_events. created_at is assumed, not
  // guaranteed — retry unordered if the ordered read fails, and show an
  // honest error (never fake rows) if both fail.
  let auditRows: Array<Record<string, unknown>> = [];
  let auditError = false;
  const ordered = await supabase.from("audit_events").select("*").order("created_at", { ascending: false }).limit(50);
  if (ordered.error) {
    const unordered = await supabase.from("audit_events").select("*").limit(50);
    if (unordered.error) auditError = true;
    else auditRows = (unordered.data ?? []) as Array<Record<string, unknown>>;
  } else {
    auditRows = (ordered.data ?? []) as Array<Record<string, unknown>>;
  }

  const courses = courseRows ?? [];
  const roleCounts = { student: 0, teacher: 0, admin: 0 };
  for (const row of roleRows ?? []) {
    if (row.role === "student" || row.role === "teacher" || row.role === "admin") roleCounts[row.role as keyof typeof roleCounts] += 1;
  }
  // Categories: there is NO categories table — category is a free-text
  // field on courses. Group the REAL distinct values with counts; an
  // empty category is shown as "بلا تصنيف", never invented.
  const categoryMap = new Map<string, { labelAr: string; labelEn: string; total: number; published: number }>();
  for (const course of courses) {
    const labelAr = (course.category_ar ?? "").trim();
    const labelEn = (course.category_en ?? "").trim();
    const key = labelAr || labelEn || "—";
    const entry = categoryMap.get(key) ?? { labelAr: labelAr || "بلا تصنيف", labelEn, total: 0, published: 0 };
    entry.total += 1;
    if (course.status === "published") entry.published += 1;
    categoryMap.set(key, entry);
  }
  const categories = [...categoryMap.values()].sort((a, b) => b.total - a.total);
  const publishedCount = courses.filter((course) => course.status === "published").length;

  // Module config: null when the table is unreadable (migration not
  // applied yet) — toggles are hidden behind an honest note, not faked.
  const moduleConfig: PlatformModuleRow[] | null = modulesError
    ? null
    : MODULE_LABELS.map(({ key, label }) => {
        const row = (moduleRows ?? []).find((item) => item.key === key);
        return { key, label, enabled: row ? Boolean(row.enabled) : null, configured: Boolean(row) };
      });
  const cmsCount = countMap.get("cms_pages");
  const mediaCount = countMap.get("media_assets");

  return <main className="section"><div className="container platform-admin"><div className="platform-admin-header"><div><span className="eyebrow"><span className="eyebrow-dot" />SUPER ADMIN</span><h1>رقابة وحدات المنصة</h1><p>الأرقام التالية تُقرأ من قاعدة البيانات الحالية فقط. لا توجد بيانات تجريبية أو تقديرات مخفية.</p></div><Link href="/admin" className="button button-secondary">العودة للإدارة</Link></div>
  {params.status === "module-saved" && <p className={styles.notice} role="status">تم حفظ إعداد الوحدة.</p>}
  {params.status === "module-error" && <p className={`${styles.notice} ${styles.noticeError}`} role="alert">تعذر حفظ إعداد الوحدة. تحقق من تطبيق الترحيل 20261130050000_platform_modules أولًا.</p>}

  <section className={styles.section} aria-labelledby="platform-overview-title"><h2 id="platform-overview-title" className={styles.sectionTitle}>نظرة عامة</h2><p className={styles.sectionNote}>عدد الحسابات والأكاديميات والدورات والأدوار كما هي في قاعدة البيانات الآن.</p><div className="platform-card-grid">
    <article className="platform-metric"><span>المستخدمون المسجلون</span><strong>{usersError ? "—" : usersCount ?? 0}</strong><small>حسابات profiles</small></article>
    <article className="platform-metric"><span>الأكاديميات</span><strong>{academiesError ? "—" : academiesCount ?? 0}</strong><small>سجلات academies</small></article>
    <article className="platform-metric"><span>الدورات (منشورة / إجمالي)</span><strong>{coursesError ? "—" : `${publishedCount} / ${courses.length}`}</strong><small>سجلات courses</small></article>
    <article className="platform-metric"><span>الأدوار</span><strong>{rolesError ? "—" : `${roleCounts.admin} مدير · ${roleCounts.teacher} مدرس · ${roleCounts.student} طالب`}</strong><small>صفوف user_roles (قد يحمل الحساب أكثر من دور)</small></article>
  </div></section>

  <section className={styles.section} aria-labelledby="platform-modules-title"><h2 id="platform-modules-title" className={styles.sectionTitle}>سجلات الوحدات</h2><p className={styles.sectionNote}>عدادات حقيقية من الجداول المرتبطة بكل وحدة. «—» تعني أن القراءة تعذرت، وليست صفرًا.</p><div className="platform-card-grid">{modules.map(([key, label, related]) => <article className="platform-metric" key={key}><span>{label}</span><strong>{countMap.get(key) ?? "—"}</strong><small>{related === key ? "سجل" : `السجل المرتبط: ${related}`}</small></article>)}</div></section>

  <section className={styles.section} aria-labelledby="platform-categories-title"><h2 id="platform-categories-title" className={styles.sectionTitle}>التصنيفات</h2><p className={styles.sectionNote}>لا يوجد جدول تصنيفات — التصنيف حقل نصي حر في الدورة. المجموعات التالية هي القيم الفعلية المميزة في الدورات الحالية مع عدد الدورات في كل منها.</p>
  {coursesError ? <p className={styles.empty} role="alert">تعذرت قراءة الدورات من قاعدة البيانات، فلا يمكن عرض التصنيفات الآن.</p> : categories.length === 0 ? <p className={styles.empty}>لا توجد دورات في قاعدة البيانات بعد، فلا تصنيفات لعرضها.</p> : <div className={styles.list}>{categories.map((category) => <div className={styles.row} key={`${category.labelAr}|${category.labelEn}`}><div className={styles.rowMain}><strong>{category.labelAr}{category.labelEn && category.labelEn !== category.labelAr ? ` — ${category.labelEn}` : ""}</strong><small>{category.published} منشورة من أصل {category.total}</small></div><span className={styles.count}>{category.total}</span></div>)}</div>}
  </section>

  <section className={styles.section} aria-labelledby="platform-cms-media-title"><h2 id="platform-cms-media-title" className={styles.sectionTitle}>المحتوى والوسائط</h2><p className={styles.sectionNote}>صفحات CMS والوسائط تُدار من صفحتين مستقلتين؛ الأرقام هنا من نفس الجداول.</p><div className="platform-card-grid">
    <Link href="/admin/cms" className={styles.linkCard}><strong>إدارة صفحات CMS</strong><span>{cmsCount ?? "—"} صفحة في cms_pages</span><b>فتح إدارة المحتوى ←</b></Link>
    <Link href="/admin/media" className={styles.linkCard}><strong>إدارة الوسائط</strong><span>{mediaCount ?? "—"} ملفًا في media_assets</span><b>فتح مدير الوسائط ←</b></Link>
  </div></section>

  <section className={styles.section} aria-labelledby="platform-toggles-title"><h2 id="platform-toggles-title" className={styles.sectionTitle}>إدارة الوحدات</h2><p className={styles.sectionNote}>تشغيل الوحدات أو إيقافها. كل تبديل يتطلب تأكيدًا صريحًا قبل الحفظ. ملاحظة: التبديل يحفظ إعدادًا في قاعدة البيانات فقط — قراءة هذا الإعداد من صفحات الوحدات لإخفائها فعليًا خطوة لاحقة، والوحدة «الرسائل» بلا واجهة أو جدول بعد.</p>
  {moduleConfig === null ? <p className={styles.empty}>إعدادات الوحدات غير متاحة بعد — طبّق الترحيل 20261130050000_platform_modules على قاعدة البيانات أولًا، وستظهر المفاتيح هنا مفعّلة افتراضيًا.</p> : <AdminPlatformModules modules={moduleConfig} />}
  </section>

  <section className={styles.section} aria-labelledby="platform-audit-title"><h2 id="platform-audit-title" className={styles.sectionTitle}>سجل التدقيق (أحدث 50 حدثًا)</h2><p className={styles.sectionNote}>قراءة مباشرة من جدول audit_events. أعمدة الجدول غير موثقة في Git، فتُعرض الحقول المتاحة فقط؛ الصفوف الفارغة أو غير المقروءة لا تُستبدل بسجلات تجريبية.</p>
  {auditError ? <p className={styles.empty} role="alert">تعذرت قراءة جدول audit_events (قد يكون غير متاح لدور المسؤول الحالي أو غير موجود). لا توجد أحداث معروضة — وليست صفرًا مؤكدًا.</p> : auditRows.length === 0 ? <p className={styles.empty}>لا توجد أحداث تدقيق مسجلة في قاعدة البيانات بعد.</p> : <div className={styles.list}>{auditRows.map((row, index) => {
    const action = pickText(row, ["event_type", "action", "type", "event"]) ?? "حدث غير مصنف";
    const actor = pickText(row, ["actor_email", "actor_id", "user_id", "created_by"]) ?? "—";
    const at = formatAuditTime(row["created_at"]);
    const detail = pickDetail(row);
    return <div className={styles.row} key={String(row["id"] ?? index)}><div className={styles.rowMain}><strong>{action}</strong><span className={styles.auditMeta}><span>الفاعل: <span dir="ltr">{actor}</span></span><span>{at}</span></span>{detail && <span className={styles.auditDetail}>{detail}</span>}</div></div>;
  })}</div>}
  </section>

  <div className="platform-state"><h2>الميزات المحمية</h2><p>الدفع والاشتراكات والعمولات غير مفعلة. Nurse AI محفوظ كسجل محادثات مع provider=disabled إلى أن يتم إعداد مزود وموافقة مستقلة على التكلفة والخصوصية.</p></div></div></main>;
}
