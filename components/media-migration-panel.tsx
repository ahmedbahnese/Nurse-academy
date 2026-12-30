"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Comparison = {
  sourceCount: number;
  sourceBytes: number;
  matchedCount: number;
  matchedBytes: number;
  missingTotal: number;
  mismatchedTotal: number;
  extraCount: number;
  complete: boolean;
};

type BatchResponse = {
  error?: string;
  missing?: string[];
  failures?: unknown[];
  comparison?: Comparison;
  nextCursor?: string | null;
  done?: boolean;
};

type Status = {
  config: {
    b2Configured: boolean;
    b2MediaEnabled: boolean;
    bucket: string | null;
    region: string | null;
    sourceConfigured: boolean;
    missing: string[];
  };
  b2Reachable: boolean | null;
  b2ObjectCount: number | null;
  b2ObjectBytes: number | null;
  comparison: Comparison | null;
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB"];
  let value = bytes / 1024;
  let unit = units[0];
  for (let i = 1; i < units.length && value >= 1024; i += 1) {
    value /= 1024;
    unit = units[i];
  }
  return `${value.toFixed(1)} ${unit}`;
}

/**
 * Batch 32 — admin panel for the one-time Supabase → B2 media copy.
 * Calls POST /api/admin/media-migration in chunks until done; every chunk
 * is resumable, so closing the page mid-way loses nothing — reopening and
 * pressing start again skips everything already copied.
 */
export function MediaMigrationPanel({ ar }: { ar: boolean }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [comparison, setComparison] = useState<Comparison | null>(null);
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState<string>("");
  const stopRef = useRef(false);

  const loadStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/media-migration", { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as Status;
      setStatus(data);
      if (data.comparison) setComparison(data.comparison);
    } catch {
      setMessage(ar ? "تعذّر قراءة الحالة. حدّث الصفحة وحاول تاني." : "Could not load status. Refresh and retry.");
    }
  }, [ar]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/admin/media-migration", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status));
        return (await res.json()) as Status;
      })
      .then((data) => {
        if (cancelled) return;
        setStatus(data);
        if (data.comparison) setComparison(data.comparison);
      })
      .catch(() => {
        if (!cancelled) {
          setMessage(ar ? "تعذّر قراءة الحالة. حدّث الصفحة وحاول تاني." : "Could not load status. Refresh and retry.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [ar]);

  const run = useCallback(async () => {
    stopRef.current = false;
    setRunning(true);
    setMessage(ar ? "جارٍ النسخ على دفعات…" : "Copying in batches…");
    let cursor: string | null = null;
    let failures = 0;
    try {
      for (let i = 0; i < 500; i += 1) {
        if (stopRef.current) {
          setMessage(ar ? "اتوقف. اضغط استكمال في أي وقت — المنسوخ مش هيتكرر." : "Stopped. Resume any time — copied files are skipped.");
          return;
        }
        const res: Response = await fetch("/api/admin/media-migration", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ cursor }),
        });
        const data = (await res.json().catch(() => null)) as BatchResponse | null;
        if (!res.ok || !data) {
          setMessage(
            data?.error === "not-configured"
              ? ar
                ? `إعدادات ناقصة في Vercel: ${(data.missing ?? []).join("، ")}`
                : `Missing Vercel env: ${(data.missing ?? []).join(", ")}`
              : ar
                ? "حصل خطأ أثناء النسخ. اضغط استكمال — هيكمل من مكانه."
                : "Copy error. Press resume — it continues where it stopped."
          );
          return;
        }
        failures += Array.isArray(data.failures) ? data.failures.length : 0;
        if (data.comparison) setComparison(data.comparison);
        cursor = data.nextCursor ?? null;
        if (data.done) {
          setMessage(
            failures > 0
              ? ar
                ? `خلصت الدفعات مع ${failures} ملف فشل. اضغط بدء تاني لإعادة المحاولة.`
                : `Batches finished with ${failures} failed file(s). Press start again to retry.`
              : ar
                ? "اكتمل النسخ. اضغط «تحقق» للتأكد النهائي قبل تفعيل B2."
                : "Copy complete. Press Verify for the final check before enabling B2."
          );
          return;
        }
      }
    } finally {
      setRunning(false);
      void loadStatus();
    }
  }, [ar, loadStatus]);

  const verify = useCallback(async () => {
    setRunning(true);
    try {
      const res = await fetch("/api/admin/media-migration", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "verify" }),
      });
      const data = (await res.json().catch(() => null)) as BatchResponse | null;
      if (res.ok && data?.comparison) {
        setComparison(data.comparison);
        setMessage(
          data.comparison.complete
            ? ar
              ? "التحقق ناجح: كل الملفات موجودة في B2 بنفس الحجم. آمن تفعّل B2_MEDIA_ENABLED=1 في Vercel وتعيد النشر."
              : "Verified: every file is in B2 at the same size. Safe to set B2_MEDIA_ENABLED=1 in Vercel and redeploy."
            : ar
              ? "لسه فيه ملفات ناقصة أو مختلفة الحجم — كمّل النسخ الأول."
              : "Some files are still missing or size-mismatched — finish copying first."
        );
      } else {
        setMessage(ar ? "تعذّر التحقق دلوقتي." : "Verification failed to run.");
      }
    } finally {
      setRunning(false);
    }
  }, [ar]);

  const percent =
    comparison && comparison.sourceCount > 0
      ? Math.round((comparison.matchedCount / comparison.sourceCount) * 100)
      : 0;
  const ready = status?.config.b2Configured && status?.config.sourceConfigured;

  return (
    <section className="glass-card" style={{ padding: "1.25rem", display: "grid", gap: "1rem" }}>
      {!status ? (
        <p>{ar ? "جارٍ قراءة الحالة…" : "Loading status…"}</p>
      ) : (
        <>
          <ul style={{ margin: 0, paddingInlineStart: "1.25rem", display: "grid", gap: ".35rem" }}>
            <li>
              B2:{" "}
              {status.config.b2Configured
                ? `${status.config.bucket ?? ""} (${status.config.region ?? ""}) — ${
                    status.b2Reachable
                      ? ar
                        ? `متصل، ${status.b2ObjectCount ?? 0} ملف (${formatBytes(status.b2ObjectBytes ?? 0)})`
                        : `reachable, ${status.b2ObjectCount ?? 0} objects (${formatBytes(status.b2ObjectBytes ?? 0)})`
                      : ar
                        ? "مش قادر يوصل — راجع المفاتيح والمنطقة"
                        : "unreachable — check keys/region"
                  }`
                : ar
                  ? "مش مُعدّ بعد"
                  : "not configured yet"}
            </li>
            <li>
              {ar ? "التقديم من B2" : "Serving from B2"}:{" "}
              {status.config.b2MediaEnabled ? (ar ? "مفعّل" : "enabled") : ar ? "لسه من Supabase (طبيعي قبل اكتمال النسخ)" : "still Supabase (expected before the copy completes)"}
            </li>
            {status.config.missing.length > 0 && (
              <li>
                {ar ? "متغيرات ناقصة في Vercel" : "Missing Vercel env"}: {status.config.missing.join("، ")}
              </li>
            )}
          </ul>

          {comparison && (
            <div>
              <div
                role="progressbar"
                aria-valuenow={percent}
                aria-valuemin={0}
                aria-valuemax={100}
                style={{ height: 12, borderRadius: 999, background: "rgba(120,100,180,.18)", overflow: "hidden" }}
              >
                <div style={{ width: `${percent}%`, height: "100%", background: "linear-gradient(90deg,#8a76f2,#5b4bc4)" }} />
              </div>
              <p style={{ marginTop: ".5rem" }}>
                {ar
                  ? `${comparison.matchedCount} من ${comparison.sourceCount} ملف (${percent}٪) — ${formatBytes(comparison.matchedBytes)} من ${formatBytes(comparison.sourceBytes)}`
                  : `${comparison.matchedCount} of ${comparison.sourceCount} files (${percent}%) — ${formatBytes(comparison.matchedBytes)} of ${formatBytes(comparison.sourceBytes)}`}
                {comparison.missingTotal > 0 &&
                  (ar ? ` — ناقص ${comparison.missingTotal}` : ` — ${comparison.missingTotal} missing`)}
                {comparison.mismatchedTotal > 0 &&
                  (ar ? ` — مختلف الحجم ${comparison.mismatchedTotal}` : ` — ${comparison.mismatchedTotal} size-mismatched`)}
              </p>
            </div>
          )}

          <div style={{ display: "flex", gap: ".75rem", flexWrap: "wrap" }}>
            <button type="button" className="button button-primary" disabled={!ready || running} onClick={() => void run()} style={{ minHeight: 44 }}>
              {ar ? "بدء / استكمال النسخ" : "Start / resume copy"}
            </button>
            {running && (
              <button type="button" className="button button-secondary" onClick={() => { stopRef.current = true; }} style={{ minHeight: 44 }}>
                {ar ? "إيقاف" : "Stop"}
              </button>
            )}
            <button type="button" className="button button-secondary" disabled={!ready || running} onClick={() => void verify()} style={{ minHeight: 44 }}>
              {ar ? "تحقق" : "Verify"}
            </button>
          </div>
          {message && <p role="status">{message}</p>}
          <p style={{ opacity: 0.8 }}>
            {ar
              ? "النسخ ما بيحذفش أي حاجة من Supabase، ولو وقف في النص الاستكمال بيكمل من مكانه."
              : "Copying never deletes anything from Supabase; if it stops midway, resume continues where it left off."}
          </p>
        </>
      )}
    </section>
  );
}
