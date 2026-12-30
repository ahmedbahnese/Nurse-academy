"use client";

// Batch 31 error boundary (dashboard segment). Arabic, honest wording —
// no claim that data was saved or lost.
export default function DashboardError({
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <section className="section">
      <div className="container">
        <div className="glass-card platform-state platform-state-error" role="alert">
          <span className="platform-state-icon" aria-hidden="true">!</span>
          <h2>حدث خطأ في لوحة التحكم</h2>
          <p>تعذّر عرض هذه الصفحة من لوحتك الآن. جرّب إعادة المحاولة، وإذا استمرت المشكلة عد بعد قليل.</p>
          <p>
            <button type="button" className="button button-primary" onClick={() => reset()}>
              إعادة المحاولة
            </button>
          </p>
        </div>
      </div>
    </section>
  );
}
