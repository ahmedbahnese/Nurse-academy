import type { Metadata } from "next";
import Link from "next/link";
import { PageHero } from "@/components/page-hero";
import { InfoBlock } from "@/components/info-page";
import { seoMetadataForPage } from "@/lib/site-settings";

// ISR 60s so Website CMS edits (header/footer/SEO) appear without a rebuild.
export const revalidate = 60;

export function generateMetadata(): Promise<Metadata> {
  return seoMetadataForPage("help", {
  title: "مركز المساعدة",
  description: "كيف تستخدم Nurse Academy: إنشاء حساب، التسجيل في دورة، متابعة الدروس، أداء الامتحانات، والحصول على الشهادة.",
  path: "/help",
  keywords: ["مساعدة نيرس أكاديمي", "كيف أسجل في دورة", "شهادات التمريض"]
});
}

export default function HelpPage() {
  return (
    <>
      <PageHero
        title={{ ar: "مركز المساعدة", en: "Help center" }}
        description={{ ar: "خطوات عملية لاستخدام Nurse Academy من إنشاء الحساب حتى الشهادة.", en: "Practical steps for using Nurse Academy, from creating an account to earning your certificate." }}
      />
      <section className="section section-tight">
        <div className="container">
          <InfoBlock
            titleAr="1. أنشئ حسابًا مجانيًا"
            titleEn="1. Create a free account"
            childrenAr={<p>من صفحة <Link href="/signup">إنشاء حساب</Link> أدخل اسمك وبريدك الإلكتروني وكلمة مرور، وسيُنشأ حسابك بدور الطالب. الحساب مجاني ولا يتطلب أي بيانات دفع. إذا نسيت كلمة المرور، استخدم رابط «نسيت كلمة المرور؟» في صفحة الدخول لإعادة تعيينها عبر بريدك.</p>}
            childrenEn="From the sign-up page, enter your name, email address, and a password, and your account is created with the student role. The account is free and needs no payment details. If you forget your password, use the 'Forgot your password?' link on the sign-in page to reset it by email."
          />
          <InfoBlock
            titleAr="2. تصفح الدورات وسجّل فيها"
            titleEn="2. Browse courses and enroll"
            childrenAr={<p>تصفح <Link href="/catalog">كتالوج الدورات</Link> وابحث بالعنوان أو الموضوع أو التصنيف أو المستوى. تظهر في الكتالوج الدورات المنشورة فقط. افتح صفحة الدورة واضغط «التسجيل في الدورة» — التسجيل مجاني وفوري، وبعده تظهر الدورة في لوحة حسابك.</p>}
            childrenEn="Browse the course catalog and search by title, topic, category, or level. Only published courses appear there. Open a course page and press 'Enroll in the course' — enrollment is free and immediate, and the course then appears on your dashboard."
          />
          <InfoBlock
            titleAr="3. تابع الدروس والموارد"
            titleEn="3. Follow the lessons and resources"
            childrenAr={<p>داخل الدورة المسجل فيها، افتح الدروس بالترتيب من لوحة حسابك أو من صفحة الدورة. قد ترفق الدروس موارد تعليمية (ملفات أو وسائط) يمكنك تنزيلها. يُحفظ تقدمك تلقائيًا كلما أكملت درسًا.</p>}
            childrenEn="Inside a course you are enrolled in, open its lessons in order from your dashboard or the course page. Lessons may include learning resources (files or media) you can download. Your progress is saved automatically as you complete each lesson."
          />
          <InfoBlock
            titleAr="4. أدِّ الامتحانات والواجبات"
            titleEn="4. Take exams and submit assignments"
            childrenAr={<p>تظهر الامتحانات المنشورة في صفحة الدورة، ولكل امتحان مدة وعدد محاولات ونسبة نجاح محددة — اقرأ التعليمات قبل البدء لأن المؤقت قد لا يتوقف. الواجبات تُسلَّم نصًا من صفحة الواجب، ويراها مدرّس الدورة ليصححها؛ وتُصحح الإجابات المقالية في الامتحانات يدويًا بعد التسليم.</p>}
            childrenEn="Published exams appear on the course page; each exam has a duration, an attempt limit, and a pass mark — read the instructions before starting, as the timer may not pause. Assignments are submitted as text from the assignment page, and the course teacher grades them; essay answers in exams are also graded manually after submission."
          />
          <InfoBlock
            titleAr="5. احصل على شهادتك وتحقق منها"
            titleEn="5. Earn your certificate and verify it"
            childrenAr={<p>عند اجتياز امتحان الدورة وإكمال جميع دروسها تُصدر شهادة إتمام تلقائيًا وتظهر في لوحة حسابك، ويمكنك تنزيلها كملف PDF. للتحقق من أي شهادة، افتح صفحة <Link href="/certificates/verify">التحقق من الشهادات</Link> وأدخل رقمها الفريد.</p>}
            childrenEn="When you pass the course exam and complete all its lessons, a completion certificate is issued automatically and appears on your dashboard, and you can download it as a PDF. To verify any certificate, open the certificate verification page and enter its unique number."
          />
          <InfoBlock
            titleAr="أنا مدرّس — كيف أنشر دورة؟"
            titleEn="I'm a teacher — how do I publish a course?"
            childrenAr={<p>حسابات المدرسين تُنشأ وتُفعَّل من إدارة المنصة؛ لا يمكن تحويل حساب طالب إلى مدرّس من داخل الحساب. إذا كنت مدرّسًا وتريد النشر على المنصة، راسل الإدارة عبر <Link href="/contact">نموذج التواصل</Link> مع ذكر بياناتك وتخصصك. بعد تفعيل دور المدرّس، تبني دورتك من لوحة المدرّس: الأقسام والدروس والامتحانات، ثم تنشرها لتظهر في الكتالوج.</p>}
            childrenEn="Teacher accounts are created and activated by the platform administrators; a student account cannot be switched to teacher from inside the account. If you are a teacher and want to publish on the platform, contact the administrators through the contact form with your details and specialty. Once the teacher role is activated, you build your course from the teacher dashboard — sections, lessons, and exams — then publish it so it appears in the catalog."
          />
          <InfoBlock
            titleAr="مشكلة تقنية أو سؤال آخر؟"
            titleEn="A technical problem or another question?"
            childrenAr={<p>راسلنا عبر <Link href="/contact">صفحة التواصل</Link> واذكر ما حدث بالتفصيل (الصفحة التي كنت فيها، والرسالة التي ظهرت لك إن وجدت). تُحفظ رسالتك لدى إدارة المنصة ويرد عليها فريق الإدارة. وللأسئلة المتكررة، راجع <Link href="/faq">الأسئلة الشائعة</Link>.</p>}
            childrenEn="Write to us through the contact page and describe what happened in detail (the page you were on and any message you saw). Your message is stored for the platform administrators, who will reply. For common questions, see the FAQ."
          />
        </div>
      </section>
    </>
  );
}
