import type { Metadata } from "next";
import Link from "next/link";
import { requireCourseManager } from "@/lib/auth";
import { createTeacherCourseAction } from "@/app/dashboard/instructor/actions";
import { createSeoMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = createSeoMetadata({
  title: "إنشاء دورة جديدة",
  description: "إنشاء دورة مسودة خاصة بالمدرس في Nurse Academy — النشر بيد إدارة المنصة.",
  path: "/dashboard/instructor/new-course",
  index: false,
  follow: false
});

type Props = { searchParams: Promise<{ status?: string }> };

const NOTICES: Record<string, { ar: string; en: string }> = {
  invalid: {
    ar: "البيانات غير مكتملة — اكتب عنوان الدورة على الأقل.",
    en: "Missing data — enter at least the course title."
  },
  "topics-invalid": {
    ar: "بعض أسطر قائمة المواضيع غير صالحة — كل سطر موضوع واحد بعنوان لا يتجاوز 160 حرفًا، ويمكن إضافة | عدد الدقائق في آخر السطر.",
    en: "Some topic lines are invalid — one topic per line, title up to 160 characters, optional | minutes at the end."
  },
  "course-error": {
    ar: "تعذر إنشاء الدورة. تحقق من البيانات أو أعد المحاولة.",
    en: "The course could not be created. Check the data or try again."
  },
  "course-create-unavailable": {
    ar: "إنشاء الدورات للمدرسين غير مفعّل بعد في قاعدة البيانات — اطلب من إدارة المنصة تفعيله ثم أعد المحاولة. لم تُحفظ أي بيانات.",
    en: "Teacher course creation is not enabled in the database yet — ask the platform admin to enable it, then retry. Nothing was saved."
  }
};

export default async function NewTeacherCoursePage({ searchParams }: Props) {
  const user = await requireCourseManager();
  const isEnglish = user.preferredLanguage === "en";
  const query = await searchParams;
  const notice = query.status ? NOTICES[query.status] : undefined;
  return (
    <main className="section" dir={isEnglish ? "ltr" : "rtl"}>
      <div className="container">
        <Link href="/dashboard/instructor" className="instructor-back">
          ← {isEnglish ? "Instructor dashboard" : "لوحة المدرس"}
        </Link>
        <header className="page-heading">
          <span className="eyebrow"><span className="eyebrow-dot" />TEACHER COURSE · DRAFT</span>
          <h1>{isEnglish ? "Create a new course" : "إنشاء دورة جديدة"}</h1>
          <p>
            {isEnglish
              ? "Your course starts as a private draft owned by you. Build its sections and lessons, then publish it yourself when its lessons are complete."
              : "دورتك تبدأ مسودة خاصة بك. ابنِ أقسامها ودروسها، ثم تراجعها إدارة المنصة وتنشرها — المدرس لا ينشر مباشرة."}
          </p>
        </header>
        {notice && <div className="builder-notice" role="alert">{isEnglish ? notice.en : notice.ar}</div>}
        <section className="detail-card quick-course-card">
          <form action={createTeacherCourseAction} className="form-grid">
            <label>{isEnglish ? "Course title (Arabic)" : "عنوان الدورة بالعربية"}<input name="title_ar" required maxLength={160} /></label>
            <label>{isEnglish ? "Course title (English, optional)" : "عنوان الدورة بالإنجليزية (اختياري)"}<input name="title_en" maxLength={160} /></label>
            <label>{isEnglish ? "Category (Arabic)" : "التصنيف بالعربية"}<input name="category_ar" defaultValue="التمريض" maxLength={100} /></label>
            <label>{isEnglish ? "Category (English)" : "التصنيف بالإنجليزية"}<input name="category_en" defaultValue="Nursing" maxLength={100} /></label>
            <label>{isEnglish ? "Level (Arabic)" : "المستوى بالعربية"}<input name="level_ar" maxLength={80} /></label>
            <label>{isEnglish ? "Level (English)" : "المستوى بالإنجليزية"}<input name="level_en" maxLength={80} /></label>
            <label className="form-field form-field-wide">{isEnglish ? "Description (Arabic)" : "الوصف بالعربية"}<textarea name="description_ar" maxLength={5000} rows={3} /></label>
            <label className="form-field form-field-wide">{isEnglish ? "Description (English)" : "الوصف بالإنجليزية"}<textarea name="description_en" maxLength={5000} rows={3} /></label>
            <label className="form-field form-field-wide">
              {isEnglish ? "Topic list (optional) — one topic per line" : "قائمة المواضيع (اختياري) — سطر لكل موضوع"}
              <textarea
                name="topics"
                rows={10}
                placeholder={isEnglish ? "Intramuscular injection | 10\nBlood sampling | 8" : "الحقن العضلي | 10\nسحب عينات الدم | 8\nرسم القلب"}
              />
              <small>
                {isEnglish
                  ? "Each line becomes a section + draft lesson in order. Leave empty to build from scratch in the Course Builder."
                  : "كل سطر يصبح قسمًا + درسًا مسودة بالترتيب. اتركها فارغة للبناء من الصفر في منشئ الدورة."}
              </small>
            </label>
            <div><button className="button button-primary" type="submit">{isEnglish ? "Create draft course" : "إنشاء الدورة كمسودة"}</button></div>
          </form>
        </section>
      </div>
    </main>
  );
}
