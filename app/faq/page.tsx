import type { Metadata } from "next";
import Link from "next/link";
import { PageHero } from "@/components/page-hero";
import { seoMetadataForPage } from "@/lib/site-settings";
import styles from "./faq.module.css";

// ISR 60s so Website CMS edits (header/footer/SEO) appear without a rebuild.
export const revalidate = 60;

export function generateMetadata(): Promise<Metadata> {
  return seoMetadataForPage("faq", {
  title: "الأسئلة الشائعة",
  description: "إجابات عن أكثر الأسئلة شيوعًا في Nurse Academy: التسجيل المجاني، الدورات، الامتحانات، الواجبات، والشهادات.",
  path: "/faq",
  keywords: ["أسئلة شائعة نيرس أكاديمي", "دورات تمريض مجانية", "شهادة تمريض"]
});
}

const QA: { qAr: string; qEn: string; aAr: string; aEn: string }[] = [
  {
    qAr: "هل الدورات مجانية فعلًا؟",
    qEn: "Are the courses really free?",
    aAr: "نعم. كل الدورات في Nurse Academy مجانية بالكامل، ولا توجد مدفوعات أو اشتراكات أو رسوم شهادات، ولا نطلب أي بيانات دفع.",
    aEn: "Yes. Every course on Nurse Academy is completely free — no payments, subscriptions, or certificate fees, and we never ask for payment details."
  },
  {
    qAr: "كيف أسجّل في دورة؟",
    qEn: "How do I enroll in a course?",
    aAr: "أنشئ حسابًا مجانيًا من صفحة إنشاء حساب، ثم افتح صفحة أي دورة منشورة في الكتالوج واضغط «التسجيل في الدورة». بعد التسجيل تظهر الدورة في لوحة حسابك ويمكنك بدء دروسها فورًا.",
    aEn: "Create a free account from the sign-up page, then open any published course in the catalog and press 'Enroll in the course'. The course then appears on your dashboard and you can start its lessons right away."
  },
  {
    qAr: "هل أحتاج حسابًا لتصفح الدورات؟",
    qEn: "Do I need an account to browse courses?",
    aAr: "لا. الكتالوج والأكاديميات والمدرسين وصفحات الدورات العامة متاحة للزوار دون تسجيل دخول. الحساب مطلوب فقط للتسجيل في دورة ومتابعة الدروس والامتحانات.",
    aEn: "No. The catalog, academies, instructors, and public course pages are open to visitors without signing in. An account is only needed to enroll in a course and follow its lessons and exams."
  },
  {
    qAr: "كيف أحصل على شهادة؟",
    qEn: "How do I earn a certificate?",
    aAr: "تُصدر الشهادة تلقائيًا عند اجتياز امتحان الدورة وإكمال جميع دروسها. تظهر الشهادة في لوحة حسابك ويمكنك تنزيلها كملف PDF، ويحمل كل منها رقمًا فريدًا يمكن التحقق منه من صفحة التحقق من الشهادات.",
    aEn: "A certificate is issued automatically when you pass the course exam and complete all its lessons. It appears on your dashboard, you can download it as a PDF, and each one carries a unique number that can be verified on the certificate verification page."
  },
  {
    qAr: "ماذا لو رسبت في الامتحان؟",
    qEn: "What if I fail an exam?",
    aAr: "لكل امتحان عدد محاولات محدد يظهر في صفحة الامتحان. إذا استنفدت محاولاتك، راجع دروس الدورة وتواصل مع مدرّس الدورة أو مع الإدارة عبر نموذج التواصل.",
    aEn: "Each exam has a set attempt limit shown on the exam page. If you use up your attempts, review the course lessons and contact the course teacher or the administrators through the contact form."
  },
  {
    qAr: "كيف تُصحح الواجبات والإجابات المقالية؟",
    qEn: "How are assignments and essay answers graded?",
    aAr: "الواجبات تُسلَّم نصًا ويصححها مدرّس الدورة مع ملاحظات، وتُصحح الإجابات المقالية في الامتحانات يدويًا بعد التسليم. قد يستغرق التصحيح اليدوي بعض الوقت، وتظهر النتيجة والملاحظات في حسابك عند اكتمالها.",
    aEn: "Assignments are submitted as text and graded by the course teacher with feedback, and essay answers in exams are graded manually after submission. Manual grading can take some time; the result and feedback appear in your account once complete."
  },
  {
    qAr: "نسيت كلمة المرور، ماذا أفعل؟",
    qEn: "I forgot my password — what do I do?",
    aAr: "من صفحة الدخول اضغط «نسيت كلمة المرور؟» وأدخل بريدك الإلكتروني، وستصلك رسالة لإعادة تعيين كلمة المرور. إذا لم تصلك الرسالة، تأكد من مجلد الرسائل غير المرغوبة أو راسلنا عبر نموذج التواصل.",
    aEn: "On the sign-in page, press 'Forgot your password?' and enter your email address; you will receive a message to reset your password. If it doesn't arrive, check your spam folder or write to us through the contact form."
  },
  {
    qAr: "كيف أصبح مدرّسًا على المنصة؟",
    qEn: "How do I become a teacher on the platform?",
    aAr: "دور المدرّس يُفعَّل من إدارة المنصة فقط، ولا يمكن تحويل حساب طالب إلى مدرّس من داخل الحساب. راسل الإدارة عبر نموذج التواصل مع ذكر بياناتك وتخصصك وخبرتك.",
    aEn: "The teacher role is activated by the platform administrators only; a student account cannot be switched to teacher from inside the account. Contact the administrators through the contact form with your details, specialty, and experience."
  },
  {
    qAr: "هل تُشارك بياناتي مع أي جهة؟",
    qEn: "Is my data shared with anyone?",
    aAr: "لا. بيانات الحساب وسجلات التعلم تُحفظ في قاعدة بيانات المنصة (Supabase) ولا تُباع ولا تُشارك مع جهات خارجية. التفاصيل في سياسة الخصوصية.",
    aEn: "No. Account data and learning records are stored in the platform's database (Supabase) and are never sold or shared with outside parties. Details are in the privacy policy."
  },
  {
    qAr: "واجهت مشكلة تقنية، أين أبلّغ عنها؟",
    qEn: "I hit a technical problem — where do I report it?",
    aAr: "استخدم نموذج التواصل واذكر الصفحة التي كنت فيها وما حدث بالضبط وأي رسالة ظهرت لك. تُحفظ رسالتك لدى إدارة المنصة.",
    aEn: "Use the contact form and mention the page you were on, exactly what happened, and any message you saw. Your message is stored for the platform administrators."
  }
];

export default function FaqPage() {
  return (
    <>
      <PageHero
        title={{ ar: "الأسئلة الشائعة", en: "Frequently asked questions" }}
        description={{ ar: "إجابات مختصرة عن أكثر الأسئلة شيوعًا. لم تجد سؤالك؟ راسلنا عبر صفحة التواصل.", en: "Short answers to the most common questions. Can't find yours? Write to us through the contact page." }}
      />
      <section className="section section-tight">
        <div className="container">
          <div className="module-list">
            {QA.map((item) => (
              <details className="module" key={item.qAr}>
                <summary>{item.qAr}</summary>
                <div className={styles.answer}>
                  <p>{item.aAr}</p>
                  <p dir="ltr" lang="en">{item.aEn}</p>
                </div>
              </details>
            ))}
          </div>
          <p className={styles.actions}>
            <Link href="/contact" className="button button-primary">راسلنا عبر نموذج التواصل</Link>{" "}
            <Link href="/help" className="button button-secondary">مركز المساعدة</Link>
          </p>
        </div>
      </section>
    </>
  );
}
