"use client";

import { useState } from "react";
import { useLanguage } from "@/components/language-provider";

type Role = "student" | "instructor" | "academyManager" | "academyMember" | "platformAdmin";

export function WorkspacePreview() {
  const { locale } = useLanguage();
  const ar = locale === "ar";
  const [role, setRole] = useState<Role>("instructor");
  const roleNames: Record<Role, { ar: string; en: string }> = {
    student: { ar: "طالب", en: "Student" },
    instructor: { ar: "مدرس", en: "Instructor" },
    academyManager: { ar: "مدير أكاديمية", en: "Academy manager" },
    academyMember: { ar: "عضو أكاديمية", en: "Academy member" },
    platformAdmin: { ar: "مسؤول منصة", en: "Platform admin" }
  };
  const details: Record<Role, { ar: string[]; en: string[] }> = {
    student: { ar: ["استكشاف الدورات العامة", "معاينة المحتوى التجريبي", "رؤية تقدمه الشخصي بعد وجود حساب فعلي"], en: ["Browse public courses", "Preview sample content", "View personal progress after a real account exists"] },
    instructor: { ar: ["إدارة المحتوى المملوك أو المسند فقط", "عدم الوصول لبيانات أكاديميات أخرى دون تفويض", "عدم إدارة العمولات أو المستحقات في هذه المرحلة"], en: ["Manage only owned or assigned content", "No cross-academy access without permission", "No commission or payout management in this phase"] },
    academyManager: { ar: ["إدارة أكاديمية واحدة ضمن العضوية", "دعوة الأعضاء ضمن حدود الصلاحية", "عدم إنشاء دور مسؤول منصة"], en: ["Manage one academy within membership", "Invite members within permission limits", "Cannot create a platform-admin role"] },
    academyMember: { ar: ["الوصول لما فُوض به داخل الأكاديمية", "لا تنتقل الصلاحيات إلى أكاديمية أخرى", "لا تغيير لأدوار المنصة"], en: ["Access only delegated academy tasks", "Permissions do not carry to another academy", "Cannot change platform roles"] },
    platformAdmin: { ar: ["حوكمة مركزية تتطلب منحًا آمنًا", "الإجراءات الحساسة يجب أن تسجل للتدقيق", "هذا الدور للتوضيح فقط وغير قابل للتعيين هنا"], en: ["Central governance requires secure assignment", "Sensitive actions should be audited", "This role is illustrative and cannot be assigned here"] }
  };

  return (
    <section className="section"><div className="container">
      <div className="demo-banner"><span className="demo-icon">!</span><span><strong>{ar ? "محاكاة واجهة — ليست حماية فعلية" : "Interface simulation — not real security"}</strong>{ar ? "اختيار الدور أدناه يبدّل النصوص المعروضة فقط. لا توجد جلسات دخول أو صلاحيات مطبّقة." : "Selecting a role below only changes the displayed text. There are no login sessions or enforced permissions."}</span></div>
      <div className="workspace-grid" style={{ marginTop: 22 }}>
        <aside className="workspace-nav">
          <span className="section-kicker">{ar ? "مساحة عمل تجريبية" : "Sample workspace"}</span>
          <a className="active" href="#overview">{ar ? "نظرة عامة" : "Overview"}</a>
          <a href="#courses">{ar ? "المحتوى التعليمي" : "Learning content"}</a>
          <a href="#members">{ar ? "الأعضاء والصلاحيات" : "Members and permissions"}</a>
          <a href="#scope">{ar ? "حدود النطاق" : "Scope boundaries"}</a>
        </aside>
        <div className="workspace-content" id="overview">
          <span className="eyebrow"><span className="eyebrow-dot" />{ar ? "نموذج بيانات توضيحي" : "Illustrative sample data"}</span>
          <h1 className="section-title" style={{ marginTop: 11 }}>{ar ? "مساحة الأكاديمية" : "Academy workspace"}</h1>
          <p className="section-copy">{ar ? "أكاديمية الرعاية — نموذج. تعرض هذه الشاشة فكرة مساحة العمل ولا تنفذ عمليات إدارة حقيقية." : "Care Academy — sample. This screen illustrates a workspace concept; no real management actions are performed."}</p>
          <div className="form-field" style={{ maxWidth: 360, marginTop: 20 }}>
            <label htmlFor="role-preview">{ar ? "اعرض تصور الصلاحيات لدور:" : "Preview permission concepts for:"}</label>
            <select id="role-preview" value={role} onChange={(event) => setRole(event.target.value as Role)}>
              {(Object.keys(roleNames) as Role[]).map((key) => <option key={key} value={key}>{roleNames[key][locale]}</option>)}
            </select>
          </div>
          <div className="detail-card" style={{ marginTop: 20 }} id="courses">
            <h2>{ar ? "مفاهيم الصلاحيات" : "Permission concepts"}</h2>
            <p>{ar ? `الدور المحدد: ${roleNames[role].ar}. هذه أمثلة تصميمية لا تتحقق من هوية المستخدم.` : `Selected role: ${roleNames[role].en}. These are design examples; no user identity is checked.`}</p>
            <ul style={{ paddingInlineStart: 22, color: "#586e82", lineHeight: 2, fontSize: 13 }}>{details[role][locale].map((item) => <li key={item}>{item}</li>)}</ul>
          </div>
          <div className="detail-card" style={{ marginTop: 16 }} id="members">
            <h2>{ar ? "الأعضاء" : "Members"}</h2>
            <p>{ar ? "ستظهر العضويات الفعلية بعد بناء المصادقة وقاعدة البيانات. لا تعرض هذه المعاينة بيانات أشخاص." : "Real memberships would appear after authentication and a database are implemented. This preview shows no personal member data."}</p>
            <div className="empty-state" style={{ padding: 20 }}>{ar ? "لا توجد عضويات محفوظة في هذه النسخة." : "No memberships are stored in this prototype."}</div>
          </div>
          <div className="detail-card" style={{ marginTop: 16 }} id="scope">
            <h2>{ar ? "حدود الثقة" : "Trust boundaries"}</h2>
            <table className="permission-table"><thead><tr><th>{ar ? "النطاق" : "Scope"}</th><th>{ar ? "المبدأ" : "Principle"}</th></tr></thead><tbody>
              <tr><td>Platform</td><td>{ar ? "منح إداري مقيد وليس تسجيلًا مفتوحًا." : "Restricted administrative grant, never open self-registration."}</td></tr>
              <tr><td>Academy</td><td>{ar ? "عضوية فعالة وصلاحية ضمن أكاديمية محددة." : "Active membership and permission within one academy."}</td></tr>
              <tr><td>Course</td><td>{ar ? "إسناد لمقرر ومهمة محددين." : "Assignment to a specific course and task."}</td></tr>
              <tr><td>Student</td><td>{ar ? "بياناته وتقدمه الشخصي فقط." : "Own account and learning progress only."}</td></tr>
            </tbody></table>
          </div>
        </div>
      </div>
    </div></section>
  );
}
