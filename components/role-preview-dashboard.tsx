import Link from "next/link";

export type PreviewRole = "student" | "academy-manager" | "academy-instructor" | "independent-instructor";

type Locale = "ar" | "en";
type RoleConfig = {
  title: string;
  description: string;
  modules: string[];
  emptyTitle: string;
  emptyBody: string;
};

function roleConfig(role: PreviewRole, en: boolean): RoleConfig {
  if (role === "student") return en
    ? { title: "Student workspace", description: "A read-only visual preview of the learner experience.", modules: ["My courses", "Learning progress", "Nurse AI", "Certificates"], emptyTitle: "No learner records loaded", emptyBody: "Preview deliberately does not query a student account or use administrator access to retrieve learner data." }
    : { title: "مساحة الطالب", description: "معاينة بصرية للقراءة فقط لتجربة المتعلم.", modules: ["دوراتي", "تقدمي التعليمي", "Nurse AI", "الشهادات"], emptyTitle: "لم تُحمّل سجلات طالب", emptyBody: "لا تستعلم المعاينة عن حساب طالب ولا تستخدم صلاحية المدير لجلب بيانات المتعلمين." };
  if (role === "academy-manager") return en
    ? { title: "Academy manager workspace", description: "Visual preview only; no academy membership or scope is assumed.", modules: ["Academy overview", "Courses", "Instructors", "Reports"], emptyTitle: "No academy selected", emptyBody: "Academy records and member controls are omitted until the actual membership scope and RLS permissions are verified." }
    : { title: "مساحة مدير الأكاديمية", description: "معاينة بصرية فقط؛ لا يُفترض وجود عضوية أو نطاق لأكاديمية.", modules: ["نظرة عامة", "الدورات", "المدرسون", "التقارير"], emptyTitle: "لم تُحدد أكاديمية", emptyBody: "لا تُحمّل سجلات أو أدوات عضوية حتى التحقق من نطاق العضوية وصلاحيات RLS الفعلية." };
  if (role === "academy-instructor") return en
    ? { title: "Academy instructor workspace", description: "Preview of an instructor attached to an academy; affiliation is not simulated.", modules: ["Assigned courses", "Learning content", "Students", "Activities"], emptyTitle: "No instructor assignments loaded", emptyBody: "No course or student data is queried in this preview, and academy membership is not represented as an authorization." }
    : { title: "مساحة مدرس عضو بأكاديمية", description: "معاينة مدرس مرتبط بأكاديمية؛ لا تُحاكى العضوية أو الصلاحيات.", modules: ["الدورات المسندة", "المحتوى التعليمي", "الطلاب", "الأنشطة"], emptyTitle: "لم تُحمّل إسنادات المدرس", emptyBody: "لا تُستعلم المعاينة عن دورات أو طلاب، ولا تُعامل عضوية الأكاديمية كأنها تفويض فعلي." };
  return en
    ? { title: "Independent instructor workspace", description: "Visual preview of the standalone instructor experience.", modules: ["My courses", "Course status", "Learning content", "Teaching tools"], emptyTitle: "No instructor records loaded", emptyBody: "This preview does not use administrator privileges as instructor privileges or retrieve another user’s records." }
    : { title: "مساحة المدرس المستقل", description: "معاينة بصرية لتجربة المدرس المستقل.", modules: ["دوراتي", "حالات الدورات", "المحتوى التعليمي", "أدوات التدريس"], emptyTitle: "لم تُحمّل سجلات مدرس", emptyBody: "لا تستخدم المعاينة صلاحيات المدير بوصفها صلاحيات مدرس، ولا تسترجع سجلات مستخدم آخر." };
}

const previewLinks: { role: PreviewRole; path: string; ar: string; en: string }[] = [
  { role: "student", path: "/admin/preview/student", ar: "الطالب", en: "Student" },
  { role: "academy-manager", path: "/admin/preview/academy-manager", ar: "مدير الأكاديمية", en: "Academy manager" },
  { role: "academy-instructor", path: "/admin/preview/academy-instructor", ar: "مدرس أكاديمية", en: "Academy instructor" },
  { role: "independent-instructor", path: "/admin/preview/independent-instructor", ar: "مدرس مستقل", en: "Independent instructor" }
];

export function RolePreviewDashboard({ role, locale }: { role: PreviewRole; locale: Locale }) {
  const en = locale === "en";
  const config = roleConfig(role, en);
  return <div className="admin-console role-preview-console" dir={en ? "ltr" : "rtl"}>
    <aside className="admin-sidebar">
      <Link href="/admin" className="learning-brand"><span className="learning-brand-mark" aria-hidden="true">N</span><span><strong>Nurse Academy</strong><small>LEARN · CARE · EXCEL</small></span></Link>
      <p className="learning-nav-label">{en ? "ROLE PREVIEW" : "معاينة الأدوار"}</p>
      <nav className="learning-nav" aria-label={en ? "Available role previews" : "الأدوار المتاحة للمعاينة"}>
        {previewLinks.map((item) => <Link key={item.role} href={item.path} aria-current={item.role === role ? "page" : undefined}><span aria-hidden="true">{item.role === role ? "●" : "○"}</span>{en ? item.en : item.ar}</Link>)}
      </nav>
      <div className="admin-sidebar-bottom"><Link className="button button-secondary button-small" href="/admin">{en ? "Return to platform admin" : "العودة إلى إدارة المنصة"}</Link><Link className="button button-secondary button-small" href="/account/settings">{en ? "Account settings" : "إعدادات الحساب"}</Link></div>
    </aside>
    <main className="admin-console-main">
      <div className="role-preview-notice" role="note"><strong>{en ? "Read-only interface preview" : "معاينة واجهة للقراءة فقط"}</strong><span>{en ? "Your administrator session and identity remain unchanged. No role is impersonated; no role-scoped data is loaded; all actions are disabled." : "تبقى جلسة المدير وهويته كما هي. لا انتحال لأي دور، ولا تحميل لبيانات الدور، وجميع الإجراءات معطلة."}</span></div>
      <header className="admin-heading"><div><p className="section-kicker">{en ? "ROLE EXPERIENCE" : "تجربة الدور"}</p><h1 className="page-title">{config.title}</h1><p className="page-description">{config.description}</p></div><span className="status-pill">{en ? "Preview only" : "معاينة فقط"}</span></header>
      <nav className="role-preview-switcher" aria-label={en ? "Switch preview" : "تبديل المعاينة"}>{previewLinks.map((item) => <Link key={item.role} className={item.role === role ? "is-active" : ""} href={item.path}>{en ? item.en : item.ar}</Link>)}</nav>
      <section className="role-preview-module-grid" aria-label={en ? "Role dashboard areas" : "أقسام لوحة الدور"}>
        {config.modules.map((module, index) => <article className="admin-stat-card role-preview-module" key={module}><span aria-hidden="true">0{index + 1}</span><div><small>{module}</small><strong>—</strong></div></article>)}
      </section>
      <section className="admin-section role-preview-empty-state" aria-labelledby="role-preview-empty-title"><p className="section-kicker">{en ? "NO DATA LOADED" : "لم تُحمّل بيانات"}</p><h2 id="role-preview-empty-title">{config.emptyTitle}</h2><p>{config.emptyBody}</p><p>{en ? "This is not a test of the target role’s permissions. To test actual access, use a separately authorized account after the permission model is reviewed." : "هذه ليست تجربة لصلاحيات الدور المستهدف. لاختبار الوصول الحقيقي، استخدم حسابًا مخولًا مستقلًا بعد مراجعة نموذج الصلاحيات."}</p></section>
      <p className="role-preview-footer">{en ? "Preview contains no forms, server actions, database writes, or administrator-derived learner data." : "لا تتضمن المعاينة نماذج أو إجراءات خادمية أو كتابة قاعدة بيانات أو بيانات متعلم مستمدة من صلاحية المدير."}</p>
    </main>
  </div>;
}
