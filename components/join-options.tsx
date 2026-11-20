"use client";

import Link from "next/link";
import { useLanguage } from "@/components/language-provider";

export function JoinOptions() {
  const { locale } = useLanguage();
  const ar = locale === "ar";

  return (
    <section className="section">
      <div className="container">
        <div className="demo-banner">
          <span className="demo-icon" aria-hidden="true">i</span>
          <span>
            <strong>{ar ? "معاينة فقط" : "Preview only"}</strong>
            {ar
              ? "لا تدخل بيانات شخصية حقيقية. لا تُرسل أي معلومة إلى خادم أو تحفظ في قاعدة بيانات."
              : "Do not enter real personal information. Nothing is sent to a server or stored in a database."}
          </span>
        </div>
        <div className="directory-grid" style={{ marginTop: 23 }}>
          <article className="directory-card">
            <span className="directory-avatar" aria-hidden="true">01</span>
            <div>
              <h2>{ar ? "مدرس مستقل" : "Independent instructor"}</h2>
              <p>{ar
                ? "معاينة لملف المدرس ونوع المعلومات التي قد تُطلب بعد توفير تسجيل آمن."
                : "Preview an instructor profile and the kinds of information that might be requested after secure sign-in is available."}</p>
              <div style={{ marginTop: 15 }}>
                <Link href="/join/instructor" className="button button-primary button-small">
                  {ar ? "استكشف نموذج المدرس" : "Preview the instructor form"}
                </Link>
              </div>
            </div>
          </article>
          <article className="directory-card">
            <span className="directory-avatar" aria-hidden="true">02</span>
            <div>
              <h2>{ar ? "إنشاء أكاديمية" : "Create an academy"}</h2>
              <p>{ar
                ? "معاينة لبيانات صفحة الأكاديمية. إنشاء الأكاديمية الحقيقي يحتاج حسابًا وتفويضًا آمنًا."
                : "Preview academy-page details. Creating a real academy would require an account and secure authorization."}</p>
              <div style={{ marginTop: 15 }}>
                <Link href="/join/academy" className="button button-primary button-small">
                  {ar ? "استكشف نموذج الأكاديمية" : "Preview the academy form"}
                </Link>
              </div>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}
