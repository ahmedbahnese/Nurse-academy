import type { Metadata } from "next";
import Link from "next/link";
import { PageHero } from "@/components/page-hero";
import { InfoBlock } from "@/components/info-page";
import { seoMetadataForPage } from "@/lib/site-settings";

// ISR 60s so Website CMS edits (header/footer/SEO) appear without a rebuild.
export const revalidate = 60;

export function generateMetadata(): Promise<Metadata> {
  return seoMetadataForPage("terms", {
  title: "شروط الاستخدام",
  description: "شروط استخدام Nurse Academy: الحسابات والأدوار، المحتوى التعليمي، الشهادات، والاستخدام المقبول.",
  path: "/terms",
  keywords: ["شروط الاستخدام", "شروط نيرس أكاديمي", "قواعد المنصة"]
});
}

export default function TermsPage() {
  return (
    <>
      <PageHero
        title={{ ar: "شروط الاستخدام", en: "Terms of use" }}
        description={{ ar: "القواعد التي تحكم استخدامك لمنصة Nurse Academy.", en: "The rules that govern your use of the Nurse Academy platform." }}
      />
      <section className="section section-tight">
        <div className="container">
          <InfoBlock
            titleAr="الخدمة المجانية"
            titleEn="The free service"
            childrenAr={<p>Nurse Academy منصة تعليمية مجانية. جميع الدورات والشهادات مجانية، ولا توجد مدفوعات أو اشتراكات. باستخدامك المنصة فأنت توافق على هذه الشروط وعلى <Link href="/privacy">سياسة الخصوصية</Link>.</p>}
            childrenEn="Nurse Academy is a free learning platform. All courses and certificates are free, and there are no payments or subscriptions. By using the platform you agree to these terms and to the privacy policy."
          />
          <InfoBlock
            titleAr="الحسابات والأدوار"
            titleEn="Accounts and roles"
            childrenAr={<p>أنت مسؤول عن بيانات حسابك وعن الحفاظ على سرية كلمة مرورك، وعن كل نشاط يتم من حسابك. يُنشأ كل حساب جديد بدور الطالب؛ ودورا المدرّس والمشرف يُمنحان من إدارة المنصة فقط ولا يمكن طلبهما أو تفعيلهما من داخل الحساب. لا يجوز مشاركة حسابك مع شخص آخر أو إنشاء حسابات وهمية أو انتحال هوية شخص آخر. تحتفظ الإدارة بحق إيقاف أو حذف أي حساب يخالف هذه الشروط.</p>}
            childrenEn="You are responsible for your account details, for keeping your password secret, and for all activity under your account. Every new account is created with the student role; the teacher and admin roles are granted by the platform administrators only and cannot be requested or activated from inside the account. You may not share your account with another person, create fake accounts, or impersonate anyone else. The administrators reserve the right to suspend or delete any account that violates these terms."
          />
          <InfoBlock
            titleAr="المحتوى التعليمي"
            titleEn="Learning content"
            childrenAr={<p>محتوى الدورات (الدروس والامتحانات والواجبات والموارد) من إعداد مدرّسيها وأكاديمياتها، وتبقى حقوقه لأصحابه. يجوز لك استخدام المحتوى لتعلمك الشخصي فقط، ولا يجوز إعادة نشره أو بيعه أو استخدامه تجاريًا دون إذن صاحبه. إذا رأيت محتوى مخالفًا أو منتهكًا لحقوقك، أبلغ الإدارة عبر <Link href="/contact">صفحة التواصل</Link>.</p>}
            childrenEn="Course content (lessons, exams, assignments, and resources) is prepared by its teachers and academies, and its rights remain with them. You may use the content for your personal learning only; you may not republish it, sell it, or use it commercially without its owner's permission. If you see content that violates these terms or your rights, report it to the administrators through the contact page."
          />
          <InfoBlock
            titleAr="الامتحانات والشهادات"
            titleEn="Exams and certificates"
            childrenAr={<p>الامتحانات لها مدة وعدد محاولات ونسبة نجاح محددة تُعرض قبل البدء، ويجب أداؤها بنزاهة دون غش أو مساعدة غير مصرح بها. أي محاولة للتلاعب بنتائج الامتحانات أو الدرجات — بما فيها استخدام واجهات برمجية أو أدوات خارجية للوصول المباشر إلى البيانات — تعرّض الحساب للإيقاف وإلغاء الشهادات الصادرة بناءً عليها. تُصدر الشهادة عند اجتياز الامتحان وإكمال دروس الدورة، ويمكن التحقق منها علنًا برقمها الفريد؛ ويجوز للإدارة إلغاء شهادة ثبت أنها صدرت بناءً على غش أو تلاعب.</p>}
            childrenEn="Exams have a duration, an attempt limit, and a pass mark shown before you start, and must be taken honestly, without cheating or unauthorized help. Any attempt to tamper with exam results or grades — including using APIs or external tools to reach the data directly — may lead to the account being suspended and certificates issued on that basis being revoked. A certificate is issued when you pass the exam and complete the course lessons, and it can be verified publicly by its unique number; the administrators may revoke a certificate that is proven to have been issued on the basis of cheating or tampering."
          />
          <InfoBlock
            titleAr="الاستخدام المقبول"
            titleEn="Acceptable use"
            childrenAr={<p>يُحظر استخدام المنصة لأي غرض غير قانوني، أو لنشر محتوى مسيء أو مضلل أو مخالف، أو لمضايقة المستخدمين الآخرين، أو لمحاولة الوصول غير المصرح به إلى الأنظمة أو البيانات، أو لإرسال رسائل مزعجة عبر الرسائل أو نموذج التواصل. المحادثات والرسائل داخل المنصة مخصصة لأغراض التعلم والتواصل التعليمي فقط.</p>}
            childrenEn="You may not use the platform for any unlawful purpose, to publish abusive, misleading, or infringing content, to harass other users, to attempt unauthorized access to systems or data, or to send spam through messages or the contact form. Conversations and messages inside the platform are for learning and educational communication only."
          />
          <InfoBlock
            titleAr="طبيعة المحتوى التعليمي"
            titleEn="Nature of the educational content"
            childrenAr={<p>محتوى المنصة تعليمي عام في مجال التمريض والتعليم الصحي، ولا يغني عن التدريب السريري المعتمد أو عن استشارة المختصين، ولا يُعد استشارة طبية أو تشخيصًا أو توصية علاجية لأي حالة. القرارات الطبية والتمريضية في الممارسة الفعلية تخضع لقواعد المهنة وجهات الاعتماد المختصة.</p>}
            childrenEn="The platform's content is general educational material in nursing and health education. It does not replace accredited clinical training or consulting qualified professionals, and it is not medical advice, a diagnosis, or a treatment recommendation for any condition. Medical and nursing decisions in real practice are governed by professional rules and the relevant accrediting bodies."
          />
          <InfoBlock
            titleAr="توفر الخدمة والمسؤولية"
            titleEn="Service availability and liability"
            childrenAr={<p>نسعى لإبقاء المنصة متاحة ومستقرة، لكنها تُقدم «كما هي» دون ضمانات؛ وقد تتعطل الخدمة مؤقتًا للصيانة أو لأسباب خارجة عن إرادتنا، وقد نعدّل المزايا أو نوقفها عند الحاجة. لا نتحمل مسؤولية أي خسارة ناتجة عن انقطاع الخدمة أو عن الاعتماد على المحتوى التعليمي خارج سياقه التعليمي.</p>}
            childrenEn="We aim to keep the platform available and stable, but it is provided 'as is' without guarantees; the service may be temporarily unavailable for maintenance or for reasons beyond our control, and features may be changed or discontinued when needed. We are not liable for any loss arising from service interruptions or from relying on educational content outside its learning context."
          />
          <InfoBlock
            titleAr="تغيير الشروط"
            titleEn="Changes to the terms"
            childrenAr={<p>قد نحدّث هذه الشروط عند إضافة مزايا أو تغيير طريقة عمل المنصة، وسيُعرض التحديث هنا. استمرارك في استخدام المنصة بعد أي تحديث يعني موافقتك على الشروط المحدّثة. للاستفسار عن هذه الشروط، راسلنا عبر <Link href="/contact">صفحة التواصل</Link>.</p>}
            childrenEn="We may update these terms when adding features or changing how the platform works, and updates will be shown here. Continuing to use the platform after an update means you accept the updated terms. If you have questions about these terms, write to us through the contact page."
          />
        </div>
      </section>
    </>
  );
}
