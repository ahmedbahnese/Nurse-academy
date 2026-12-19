import type { Metadata } from "next";
import Link from "next/link";
import { PageHero } from "@/components/page-hero";
import { InfoBlock } from "@/components/info-page";
import { seoMetadataForPage } from "@/lib/site-settings";

// ISR 60s so Website CMS edits (header/footer/SEO) appear without a rebuild.
export const revalidate = 60;

export function generateMetadata(): Promise<Metadata> {
  return seoMetadataForPage("privacy", {
  title: "سياسة الخصوصية",
  description: "كيف تجمع Nurse Academy بيانات الحساب وسجلات التعلم وتخزنها وتستخدمها، وما هي حقوقك.",
  path: "/privacy",
  keywords: ["سياسة الخصوصية", "خصوصية نيرس أكاديمي", "بيانات التعلم"]
});
}

export default function PrivacyPage() {
  return (
    <>
      <PageHero
        title={{ ar: "سياسة الخصوصية", en: "Privacy policy" }}
        description={{ ar: "ما البيانات التي نجمعها، وأين تُحفظ، وكيف تُستخدم، وما حقوقك.", en: "What data we collect, where it is stored, how it is used, and your rights." }}
      />
      <section className="section section-tight">
        <div className="container">
          <InfoBlock
            titleAr="ما البيانات التي نجمعها؟"
            titleEn="What data do we collect?"
            childrenAr={<p>عند إنشاء حساب نجمع اسمك وبريدك الإلكتروني وكلمة المرور (تُحفظ مشفرة عبر خدمة المصادقة) ولغتك المفضلة. أثناء التعلم تُحفظ سجلات مرتبطة بحسابك: الدورات المسجل فيها، وتقدمك في الدروس، ومحاولات الامتحانات وإجاباتها ونتائجها، والواجبات المسلمة ودرجاتها، والشهادات الصادرة لك، ورسائلك وإشعاراتك داخل المنصة. وعند استخدام نموذج التواصل نحفظ الاسم والبريد والموضوع ونص الرسالة.</p>}
            childrenEn="When you create an account we collect your name, email address, and password (stored encrypted through the authentication service) and your preferred language. While learning, records linked to your account are stored: the courses you enroll in, your lesson progress, exam attempts with answers and results, submitted assignments and grades, certificates issued to you, and your messages and notifications inside the platform. When you use the contact form we store the name, email, subject, and message text."
          />
          <InfoBlock
            titleAr="أين تُحفظ البيانات؟"
            titleEn="Where is data stored?"
            childrenAr={<p>تُحفظ جميع البيانات في قاعدة بيانات Supabase الخاصة بالمنصة، بما في ذلك ملفات الموارد التعليمية في التخزين الخاص بالمنصة. لا تُحفظ أي بيانات دفع لأن المنصة مجانية ولا تجمع أي بيانات دفع أصلًا.</p>}
            childrenEn="All data is stored in the platform's Supabase database, including learning resource files in the platform's private storage. No payment data is stored, because the platform is free and never collects payment details."
          />
          <InfoBlock
            titleAr="كيف تُستخدم البيانات؟"
            titleEn="How is data used?"
            childrenAr={<p>تُستخدم بياناتك فقط لتشغيل الخدمة التعليمية: تسجيل دخولك، وعرض دوراتك وتقدمك وشهاداتك، وتصحيح امتحاناتك وواجباتك، وإرسال إشعارات التعلم إليك، والرد على رسائل التواصل، وإدارة المنصة. لا نستخدم بياناتك لأغراض إعلانية ولا نرسل رسائل تسويقية.</p>}
            childrenEn="Your data is used only to run the learning service: signing you in, showing your courses, progress, and certificates, grading your exams and assignments, sending you learning notifications, replying to contact messages, and administering the platform. We do not use your data for advertising and we do not send marketing messages."
          />
          <InfoBlock
            titleAr="من يرى بياناتك؟"
            titleEn="Who can see your data?"
            childrenAr={<p>سجلات تعلمك خاصة بك: لا يراها الطلاب الآخرون. يرى مدرّس الدورة محاولاتك وواجباتك في دورته فقط لتصحيحها، ويرى مشرفو المنصة البيانات اللازمة لإدارة الحسابات والمحتوى. الصفحات العامة (الكتالوج والأكاديميات والمدرسون وصفحة التحقق من الشهادات) تعرض فقط المحتوى المنشور والمصرح بعرضه، ولا تعرض بريدك الإلكتروني أو سجلاتك الخاصة. ويمكن لأي شخص التحقق من شهادة عبر رقمها الفريد دون معرفة بياناتك الأخرى.</p>}
            childrenEn="Your learning records are private to you: other students cannot see them. A course teacher sees your attempts and assignments in their course only, in order to grade them, and platform administrators see the data needed to manage accounts and content. Public pages (the catalog, academies, instructors, and certificate verification) show only published, authorized content and never show your email address or private records. Anyone can verify a certificate by its unique number without learning anything else about you."
          />
          <InfoBlock
            titleAr="المشاركة مع جهات خارجية"
            titleEn="Sharing with outside parties"
            childrenAr={<p>لا نبيع بياناتك ولا نشاركها مع أي جهة خارجية لأغراض تجارية أو إعلانية. تُعالج البيانات فقط عبر مزودي البنية التحتية اللازمين لتشغيل المنصة (Supabase للمصادقة وقاعدة البيانات والتخزين، وVercel لاستضافة الموقع).</p>}
            childrenEn="We do not sell your data or share it with any outside party for commercial or advertising purposes. Data is processed only through the infrastructure providers needed to run the platform (Supabase for authentication, database, and storage, and Vercel for hosting the site)."
          />
          <InfoBlock
            titleAr="الاحتفاظ بالبيانات وحقوقك"
            titleEn="Data retention and your rights"
            childrenAr={<p>نحتفظ ببيانات حسابك وسجلات تعلمك ما دام حسابك نشطًا، لأن الشهادات الصادرة ترتبط بها. يمكنك تغيير اسمك ولغتك المفضلة وكلمة مرورك من إعدادات حسابك. لطلب نسخة من بياناتك أو حذف حسابك وسجلاتك، راسل الإدارة عبر <Link href="/contact">صفحة التواصل</Link> من البريد المسجل في حسابك، وسيتعامل فريق الإدارة مع الطلب. لاحظ أن حذف الحساب يعني فقدان الوصول إلى دوراتك وشهاداتك الصادرة.</p>}
            childrenEn="We keep your account data and learning records while your account is active, because issued certificates are linked to them. You can change your name, preferred language, and password from your account settings. To request a copy of your data or the deletion of your account and records, contact the administrators through the contact page from the email registered on your account, and the admin team will handle the request. Note that deleting your account means losing access to your courses and issued certificates."
          />
          <InfoBlock
            titleAr="ملفات تعريف الارتباط والجلسات"
            titleEn="Cookies and sessions"
            childrenAr={<p>تستخدم المنصة ملفات تعريف ارتباط الجلسة الضرورية فقط لإبقائك مسجلًا للدخول أثناء تصفحك. لا نستخدم ملفات تعريف ارتباط للتتبع الإعلاني أو لملفات تعريف سلوكية.</p>}
            childrenEn="The platform uses only the session cookies strictly needed to keep you signed in while you browse. We do not use cookies for advertising tracking or behavioral profiling."
          />
          <InfoBlock
            titleAr="تغييرات هذه السياسة"
            titleEn="Changes to this policy"
            childrenAr={<p>قد نحدّث هذه السياسة عند إضافة مزايا جديدة تتطلب جمع بيانات إضافية. سنوضح التغيير هنا، ولن نوسّع استخدام بياناتك الحالية دون إشعارك.</p>}
            childrenEn="We may update this policy when new features require collecting additional data. Changes will be explained here, and we will not expand the use of your existing data without informing you."
          />
        </div>
      </section>
    </>
  );
}
