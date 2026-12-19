import type { Metadata } from "next";
import Link from "next/link";
import { PageHero } from "@/components/page-hero";
import { InfoBlock } from "@/components/info-page";
import { seoMetadataForPage } from "@/lib/site-settings";

// ISR 60s so Website CMS edits (header/footer/SEO) appear without a rebuild.
export const revalidate = 60;

export function generateMetadata(): Promise<Metadata> {
  return seoMetadataForPage("about", {
  title: "عن Nurse Academy",
  description: "تعرّف على Nurse Academy: منصة مجانية لتعليم التمريض، بدورات منشورة وأكاديميات ومدرسين وشهادات إتمام.",
  path: "/about",
  keywords: ["عن نيرس أكاديمي", "تعليم التمريض", "منصة تعليمية مجانية"]
});
}

export default function AboutPage() {
  return (
    <>
      <PageHero
        title={{ ar: "عن Nurse Academy", en: "About Nurse Academy" }}
        description={{ ar: "منصة تعليمية مجانية لدورات التمريض والتعليم الصحي.", en: "A free learning platform for nursing courses and health education." }}
      />
      <section className="section section-tight">
        <div className="container">
          <InfoBlock
            titleAr="ما هي Nurse Academy؟"
            titleEn="What is Nurse Academy?"
            childrenAr={<p>Nurse Academy منصة تعليمية تجمع دورات التمريض والتعليم الصحي في مكان واحد. يمكن لأي زائر تصفح الدورات المنشورة والأكاديميات والمدرسين دون حساب، ويمكن لأي متعلم إنشاء حساب مجاني والتسجيل في الدورات ومتابعة دروسها وامتحاناتها من لوحة حسابه.</p>}
            childrenEn="Nurse Academy is a learning platform that brings nursing and health-education courses together in one place. Any visitor can browse published courses, academies, and instructors without an account, and any learner can create a free account, enroll in courses, and follow their lessons and exams from their dashboard."
          />
          <InfoBlock
            titleAr="مجانية بالكامل"
            titleEn="Completely free"
            childrenAr={<p>كل الدورات في Nurse Academy مجانية، ولا توجد مدفوعات أو اشتراكات أو رسوم شهادات. لا نطلب أي بيانات دفع، ولا نعرض أي محتوى مدفوع.</p>}
            childrenEn="Every course on Nurse Academy is free. There are no payments, subscriptions, or certificate fees. We never ask for payment details and never show paid content."
          />
          <InfoBlock
            titleAr="الأدوار في المنصة"
            titleEn="Roles on the platform"
            childrenAr={<p>يوجد ثلاثة أدوار فقط: <strong>طالب</strong> يسجّل في الدورات ويتابع دروسه وامتحاناته وواجباته وشهاداته؛ و<strong>مدرّس</strong> يبني الدورات والدروس والامتحانات ويصحح الواجبات والإجابات المقالية؛ و<strong>مشرف (إدارة)</strong> يدير المستخدمين والدورات والأكاديميات والمحتوى العام للمنصة. كل حساب جديد يبدأ بدور الطالب.</p>}
            childrenEn="There are only three roles: a student, who enrolls in courses and follows their lessons, exams, assignments, and certificates; a teacher, who builds courses, lessons, and exams and grades assignments and essay answers; and an admin, who manages users, courses, academies, and the platform's public content. Every new account starts as a student."
          />
          <InfoBlock
            titleAr="الدورات والشهادات"
            titleEn="Courses and certificates"
            childrenAr={<p>تُعرض في الكتالوج الدورات المنشورة فقط. تتكون الدورة من دروس منظمة في أقسام، وقد تشمل امتحانات وواجبات وموارد تعليمية. عند اجتياز امتحان الدورة وإكمال جميع دروسها تُصدر المنصة شهادة إتمام تحمل رقمًا فريدًا، ويمكن لأي شخص التحقق من الشهادة عبر صفحة التحقق العامة دون تسجيل دخول.</p>}
            childrenEn="Only published courses appear in the catalog. A course is made of lessons organized into sections, and may include exams, assignments, and learning resources. When a learner passes the course exam and completes all its lessons, the platform issues a completion certificate with a unique number, and anyone can verify that certificate on the public verification page without signing in."
          />
          <InfoBlock
            titleAr="الأكاديميات والمدرسون"
            titleEn="Academies and instructors"
            childrenAr={<p>يمكن للأكاديميات التعليمية نشر ملفات عامة ودورات مرتبطة بها، ويعرض دليل المدرسين المدرسين الذين لديهم دورات منشورة. لا تظهر في الأدلة العامة إلا الملفات المنشورة والمصرح بعرضها، ولا تُعرض بيانات تواصل خاصة مثل البريد الإلكتروني.</p>}
            childrenEn="Educational academies can publish public profiles with linked courses, and the instructor directory lists teachers who have published courses. Only published, authorized profiles appear in the public directories, and private contact details such as email addresses are never shown."
          />
          <InfoBlock
            titleAr="بياناتك"
            titleEn="Your data"
            childrenAr={<p>تُحفظ بيانات الحساب وسجلات التعلم في قاعدة بيانات Supabase الخاصة بالمنصة، ولا تُستخدم إلا لتشغيل الخدمة التعليمية. التفاصيل الكاملة في <Link href="/privacy">سياسة الخصوصية</Link>، ولأي استفسار يمكنك مراسلتنا عبر <Link href="/contact">صفحة التواصل</Link>.</p>}
            childrenEn="Account data and learning records are stored in the platform's Supabase database and are used only to run the learning service. Full details are in the privacy policy, and you can reach us through the contact page with any question."
          />
        </div>
      </section>
    </>
  );
}
