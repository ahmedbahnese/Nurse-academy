import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createCourseQuickAction } from "@/app/admin/actions";
import { createSeoMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = createSeoMetadata({ title: "إنشاء كورس سريع", description: "الصق قائمة مواضيع وسيُبنى الكورس تلقائيًا بالترتيب.", path: "/admin/quick-course", index: false, follow: false });

type Props = { searchParams: Promise<{ status?: string }> };

const NOTICES: Record<string, string> = {
  invalid: "البيانات غير مكتملة — اكتب عنوان الدورة والصق موضوعًا واحدًا على الأقل.",
  "topics-invalid": "بعض أسطر قائمة المواضيع غير صالحة — كل سطر موضوع واحد بعنوان لا يتجاوز 160 حرفًا، ويمكن إضافة | عدد الدقائق في آخر السطر.",
  "course-error": "تعذر إنشاء الدورة. تحقق من البيانات أو أعد المحاولة.",
};

export default async function QuickCoursePage({ searchParams }: Props) {
  const admin = await requireRole("admin");
  const query = await searchParams;
  const notice = query.status ? (NOTICES[query.status] ?? "تعذر تنفيذ العملية.") : "";
  void admin;
  return (
    <main className="section" dir="rtl">
      <div className="container">
        <Link href="/admin" className="instructor-back">← العودة إلى لوحة الإدارة</Link>
        <header className="page-heading">
          <span className="eyebrow"><span className="eyebrow-dot" />QUICK COURSE · PASTE &amp; BUILD</span>
          <h1>إنشاء كورس سريع</h1>
          <p>الصق قائمة المواضيع — سطر لكل موضوع — وسيُنشأ الكورس كاملًا بالترتيب: قسم + درس لكل موضوع، من غير كتابة روابط أو ترقيم يدوي.</p>
        </header>
        {notice && <div className="builder-notice" role="alert">{notice}</div>}
        <section className="detail-card quick-course-card">
          <h2>كيف يعمل؟</h2>
          <ol>
            <li>اكتب عنوان الدورة بلغة واحدة — تُترجم اللغة الأخرى تلقائيًا (مجانًا) عند الحفظ.</li>
            <li>الصق المواضيع: سطر لكل موضوع، والترتيب هنا هو ترتيب الدروس في الكورس.</li>
            <li>اختياري: أضف <code>| عدد الدقائق</code> في آخر السطر لمدة الدرس، مثل: <code>الحقن العضلي | 10</code>.</li>
            <li>كل درس يُنشأ كمسودة مع ملاحظة صريحة أن محتواه لم يُكتب بعد — أضف الفيديو والنص وقائمة التحقق من منشئ الدورة، ثم انشر الدرس قبل نشر الكورس.</li>
          </ol>
          <form action={createCourseQuickAction} className="form-grid">
            <label>عنوان الدورة بالعربية<input name="title_ar" required maxLength={160} /></label>
            <label>عنوان الدورة بالإنجليزية (اختياري)<input name="title_en" maxLength={160} /></label>
            <label>التصنيف بالعربية<input name="category_ar" defaultValue="التمريض" maxLength={100} /></label>
            <label>التصنيف بالإنجليزية<input name="category_en" defaultValue="Nursing" maxLength={100} /></label>
            <label>المستوى بالعربية<input name="level_ar" maxLength={80} /></label>
            <label>المستوى بالإنجليزية<input name="level_en" maxLength={80} /></label>
            <label className="form-field form-field-wide">الوصف بالعربية<textarea name="description_ar" maxLength={5000} rows={3} /></label>
            <label className="form-field form-field-wide">الوصف بالإنجليزية<textarea name="description_en" maxLength={5000} rows={3} /></label>
            <label className="form-field form-field-wide">قائمة المواضيع — سطر لكل موضوع<textarea
              name="topics"
              required
              rows={12}
              placeholder={"الحقن العضلي | 10\nسحب عينات الدم | 8\nرسم القلب\nالقسطرة البولية | 15"}
            /></label>
            <div><button className="button button-primary" type="submit">إنشاء الكورس بالترتيب</button></div>
          </form>
        </section>
      </div>
    </main>
  );
}
