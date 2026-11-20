"use client";

import { useState, type FormEvent } from "react";
import { useLanguage } from "@/components/language-provider";

export function DemoJoinForm({ kind }: { kind: "instructor" | "academy" }) {
  const { locale } = useLanguage();
  const ar = locale === "ar";
  const [notice, setNotice] = useState(false);
  const isInstructor = kind === "instructor";
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(true);
  }

  return (
    <section className="section"><div className="container">
      <div className="demo-banner"><span className="demo-icon">!</span><span><strong>{ar ? "لا تستخدم بيانات حقيقية" : "Do not use real information"}</strong>{ar ? "المعلومات المكتوبة هنا تبقى في واجهة المتصفح لهذه الجلسة فقط، ولا تُرسل أو تُحفظ." : "Anything entered remains in this browser interface only; it is not submitted or saved."}</span></div>
      <form className="form-card" style={{ marginTop: 22 }} onSubmit={submit}>
        <h2 className="section-title" style={{ fontSize: 25 }}>{isInstructor ? (ar ? "ملف مدرس تجريبي" : "Sample instructor profile") : (ar ? "أكاديمية تجريبية" : "Sample academy")}</h2>
        <p className="section-copy">{ar ? "هذه معاينة لتخطيط النموذج، وليست طلب تسجيل فعليًا." : "This previews the form layout; it is not a real application."}</p>
        <div className="form-grid">
          <div className="form-field"><label htmlFor="display-name">{isInstructor ? (ar ? "الاسم المعروض (مثال فقط)" : "Display name (sample only)") : (ar ? "اسم الأكاديمية (مثال فقط)" : "Academy name (sample only)")}</label><input id="display-name" type="text" placeholder={ar ? "اكتب قيمة تجريبية" : "Enter a sample value"} autoComplete="off" /></div>
          <div className="form-field"><label htmlFor="specialty">{isInstructor ? (ar ? "مجال تعليمي" : "Learning area") : (ar ? "التخصصات التعليمية" : "Learning specialties")}</label><input id="specialty" type="text" placeholder={ar ? "مثال توضيحي" : "Sample only"} autoComplete="off" /></div>
          <div className="form-field form-span"><label htmlFor="bio">{ar ? "نبذة قصيرة" : "Short description"}</label><textarea id="bio" placeholder={ar ? "لا تدخل بيانات شخصية حقيقية" : "Do not enter real personal information"} /></div>
        </div>
        <button className="button button-primary" type="submit" style={{ marginTop: 20 }}>{ar ? "معاينة رسالة التأكيد" : "Preview confirmation"}</button>
        {notice && <div className="form-message" role="status">{ar ? "هذه معاينة فقط؛ لم يُنشأ حساب أو ملف، ولم تُرسل أو تُحفظ أي بيانات." : "Preview only: no account or profile was created, and no information was submitted or saved."}</div>}
      </form>
    </div></section>
  );
}
