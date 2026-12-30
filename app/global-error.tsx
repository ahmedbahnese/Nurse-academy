"use client";

// Batch 31 global error boundary: replaces the root layout when it
// itself fails, so it must render its own <html>/<body> and import the
// global styles directly. Arabic, honest wording — no claim that data
// was saved or lost.
import "./globals.css";

export default function GlobalError({
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="ar" dir="rtl">
      <body>
        <section className="section">
          <div className="container">
            <div className="glass-card platform-state platform-state-error" role="alert">
              <span className="platform-state-icon" aria-hidden="true">!</span>
              <h2>حدث خطأ غير متوقع</h2>
              <p>تعذّر تحميل الموقع الآن. جرّب إعادة المحاولة، وإذا استمرت المشكلة عد بعد قليل.</p>
              <p>
                <button type="button" className="button button-primary" onClick={() => reset()}>
                  إعادة المحاولة
                </button>
              </p>
            </div>
          </div>
        </section>
      </body>
    </html>
  );
}
