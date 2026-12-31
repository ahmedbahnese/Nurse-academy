import {
  formatBytes,
  FREE_TIER_DASHBOARDS,
  FREE_TIER_LIMITS,
  usageLevel,
  usagePercent,
  type FreeTierConfig,
} from "@/lib/free-tier";
import type { StorageEstimate } from "@/lib/free-tier-server";

/**
 * Batch 36 — admin free-tier usage card. Every number is an ESTIMATE
 * from our own database/bucket listing, labelled as such; exact
 * provider usage lives only in the linked provider dashboards.
 * Warnings at 70% (amber) and 90% (red) of each free ceiling.
 */
export type FreeTierUsageProps = {
  ar: boolean;
  config: FreeTierConfig;
  b2Enabled: boolean;
  storage: StorageEstimate;
  storageBudgetBytes: number;
  users: number | null;
  aiToday: number | null;
};

const LEVEL_COLOR: Record<string, string> = {
  ok: "#1d9e75",
  warn: "#e8a13a",
  critical: "#e05a4e",
  over: "#c0392b",
};

function Row({
  label,
  usedText,
  limitText,
  used,
  limit,
  ar,
}: {
  label: string;
  usedText: string;
  limitText: string;
  used: number | null;
  limit: number;
  ar: boolean;
}) {
  const level = used === null ? null : usageLevel(used, limit);
  const percent = used === null ? null : usagePercent(used, limit);
  return (
    <div style={{ padding: "10px 0", borderBottom: "1px solid var(--border, #e5e0f5)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <strong>{label}</strong>
        <span>
          {usedText} / {limitText}
          {percent !== null ? ` (${percent}%)` : ""}
          {level === "warn" ? (ar ? " ⚠ اقترب من الحد" : " ⚠ near limit") : ""}
          {level === "critical" || level === "over" ? (ar ? " ⛔ خطر تجاوز الحد المجاني" : " ⛔ free-tier risk") : ""}
        </span>
      </div>
      {percent !== null && level ? (
        <div
          role="progressbar"
          aria-valuenow={Math.min(100, percent)}
          aria-valuemin={0}
          aria-valuemax={100}
          style={{ height: 8, borderRadius: 999, background: "rgba(120,100,200,.15)", marginTop: 6, overflow: "hidden" }}
        >
          <div style={{ width: `${Math.min(100, percent)}%`, height: "100%", background: LEVEL_COLOR[level] }} />
        </div>
      ) : null}
    </div>
  );
}

export function FreeTierUsageCard({ ar, config, b2Enabled, storage, storageBudgetBytes, users, aiToday }: FreeTierUsageProps) {
  const b2EgressAllowance = storage.bytes * FREE_TIER_LIMITS.b2.egressMultiplier;
  const switches: [string, boolean][] = [
    [ar ? "إيقاف الذكاء الاصطناعي" : "AI kill switch", config.aiDisabled],
    [ar ? "إيقاف الرفع" : "Uploads kill switch", config.uploadsDisabled],
    [ar ? "إيقاف تسليم الميديا" : "Media delivery kill switch", config.mediaDeliveryDisabled],
  ];
  return (
    <section className="glass-card" style={{ padding: 20, marginTop: 24 }} aria-label={ar ? "حدود الاستخدام المجاني" : "Free-tier usage limits"}>
      <h2 style={{ marginTop: 0 }}>{ar ? "حدود الاستخدام المجاني" : "Free-tier usage limits"}</h2>
      <p>
        {ar
          ? "أرقام تقديرية من قاعدة بياناتنا وقائمة ملفاتنا — ليست أرقام المزودين الرسمية. الاستهلاك الدقيق في لوحات المزودين بالأسفل. تحذير عند 70٪ وخطر عند 90٪."
          : "Estimates from our own database and file listing — not official provider numbers. Exact usage is in the provider dashboards below. Warning at 70%, risk at 90%."}
      </p>
      <Row
        ar={ar}
        label={ar ? `التخزين المستخدم (${storage.source === "bucket" ? "قائمة الملفات الفعلية" : "سجلات الوسائط فقط — تقدير جزئي"})` : `Stored files (${storage.source === "bucket" ? "actual file listing" : "media records only — partial estimate"})`}
        usedText={formatBytes(storage.bytes)}
        limitText={formatBytes(storageBudgetBytes)}
        used={storage.bytes}
        limit={storageBudgetBytes}
      />
      <Row
        ar={ar}
        label={b2Enabled ? (ar ? "سقف B2 المجاني" : "B2 free ceiling") : (ar ? "سقف Supabase المجاني للتخزين" : "Supabase free storage ceiling")}
        usedText={formatBytes(storage.bytes)}
        limitText={formatBytes(b2Enabled ? FREE_TIER_LIMITS.b2.storageBytes : FREE_TIER_LIMITS.supabase.storageBytes)}
        used={storage.bytes}
        limit={b2Enabled ? FREE_TIER_LIMITS.b2.storageBytes : FREE_TIER_LIMITS.supabase.storageBytes}
      />
      <Row
        ar={ar}
        label={ar ? "سماح خروج B2 المجاني شهريًا (3× المخزّن، تقدير)" : "B2 free monthly egress allowance (3× stored, estimate)"}
        usedText={ar ? "الاستهلاك الفعلي في لوحة B2" : "actual use in B2 dashboard"}
        limitText={formatBytes(b2EgressAllowance)}
        used={null}
        limit={Math.max(1, b2EgressAllowance)}
      />
      <Row
        ar={ar}
        label={ar ? "المستخدمون المسجلون (سقف Supabase الشهري النشط)" : "Registered users (Supabase monthly-active ceiling)"}
        usedText={users === null ? "—" : String(users)}
        limitText={String(FREE_TIER_LIMITS.supabase.monthlyActiveUsers)}
        used={users}
        limit={FREE_TIER_LIMITS.supabase.monthlyActiveUsers}
      />
      <Row
        ar={ar}
        label={ar ? "إجابات Nurse AI اليوم (كل المستخدمين)" : "Nurse AI answers today (all users)"}
        usedText={aiToday === null ? (ar ? "غير قابل للعد حاليًا" : "not countable right now") : String(aiToday)}
        limitText={String(config.aiGlobalDailyLimit)}
        used={aiToday}
        limit={config.aiGlobalDailyLimit}
      />
      <p style={{ marginTop: 14 }}>
        {ar
          ? `حدود مطبقة في الكود: ذكاء ${FREE_TIER_LIMITS.ai.perUserDailyAnswers}/يوم لكل مستخدم و${config.aiGlobalDailyLimit}/يوم للكل، ملف واحد حتى ${formatBytes(config.maxUploadBytes)}، رفع ${config.uploadsPerUserPerHour}/ساعة لكل مستخدم، روابط ميديا تنتهي بعد ${config.signedUrlTtlSeconds} ثانية.`
          : `Enforced in code: AI ${FREE_TIER_LIMITS.ai.perUserDailyAnswers}/day per user and ${config.aiGlobalDailyLimit}/day global, single file up to ${formatBytes(config.maxUploadBytes)}, ${config.uploadsPerUserPerHour} uploads/hour per user, media links expire after ${config.signedUrlTtlSeconds}s.`}
      </p>
      <p>
        {switches.map(([label, on]) => `${label}: ${on ? (ar ? "مفعّل ⛔" : "ON ⛔") : ar ? "غير مفعّل" : "off"}`).join(" · ")}
      </p>
      <p style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
        {FREE_TIER_DASHBOARDS.map((dashboard) => (
          <a key={dashboard.key} href={dashboard.url} target="_blank" rel="noreferrer">
            {ar ? dashboard.labelAr : dashboard.labelEn} ↗
          </a>
        ))}
      </p>
    </section>
  );
}
