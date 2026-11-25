"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

type Locale = "ar" | "en";
type PublishedCourse = { id: string; title_ar: string; title_en: string; slug: string; category_ar: string; category_en: string };

export function NurseAiHub({ locale, courses, loadError }: { locale: Locale; courses: PublishedCourse[]; loadError: boolean }) {
  const [query, setQuery] = useState("");
  const ar = locale === "ar";
  const visibleCourses = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase(ar ? "ar" : "en");
    if (!needle) return courses;
    return courses.filter((course) => `${ar ? course.title_ar : course.title_en} ${ar ? course.category_ar : course.category_en}`.toLocaleLowerCase(ar ? "ar" : "en").includes(needle));
  }, [ar, courses, query]);

  return <main className="nurse-ai-page" dir={ar ? "rtl" : "ltr"}>
    <div className="nurse-ai-shell">
      <header className="nurse-ai-heading"><div><span className="section-kicker">NURSE ACADEMY · AI</span><h1>{ar ? "مساعدك للتعلّم والفرص" : "Your learning and opportunity guide"}</h1><p>{ar ? "أربع مساحات واضحة؛ كل واحدة تعرض ما هو متاح فعلًا وتوضح ما لم يُفعّل بعد." : "Four focused spaces that show what is genuinely available and identify what is not enabled yet."}</p></div><Link className="button button-secondary button-small" href="/dashboard">{ar ? "العودة إلى لوحة الحساب" : "Back to account"}</Link></header>

      <nav className="nurse-ai-section-nav" aria-label={ar ? "أقسام Nurse AI" : "Nurse AI sections"}>
        <a href="#opportunities"><span>01</span>{ar ? "اكتشف الفرص" : "Discover opportunities"}</a>
        <a href="#recommendations"><span>02</span>{ar ? "رشّح لي دورة" : "Recommend a course"}</a>
        <a href="#learning"><span>03</span>{ar ? "تابع تعلّمي" : "Track my learning"}</a>
        <a href="#assistant"><span>04</span>{ar ? "اسأل Nurse AI" : "Ask Nurse AI"}</a>
      </nav>

      <section className="nurse-ai-section" id="opportunities" aria-labelledby="opportunities-title"><div className="nurse-ai-section-heading"><span className="nurse-ai-number">01</span><div><p className="section-kicker">{ar ? "مصادر موثقة فقط" : "VERIFIED SOURCES ONLY"}</p><h2 id="opportunities-title">{ar ? "اكتشف الفرص" : "Discover opportunities"}</h2></div></div><p>{ar ? "المنح والتدريب والدورات الخارجية ستظهر هنا بعد ربط مصدر موثق وبيانات منشورة يمكن التحقق منها. لا تُعرض فرص أو مواعيد تجريبية." : "Scholarships, training, and external courses will appear after a verified source and published records are connected. No sample opportunities or deadlines are shown."}</p><div className="nurse-ai-empty"><strong>{ar ? "مصدر الفرص غير مفعّل في هذه الواجهة" : "Opportunity source is not connected"}</strong><span>{ar ? "لم تُحمّل سجلات فرص من قاعدة البيانات في هذه المعاينة." : "No opportunity records are loaded by this interface."}</span></div></section>

      <section className="nurse-ai-section" id="recommendations" aria-labelledby="recommendations-title"><div className="nurse-ai-section-heading"><span className="nurse-ai-number">02</span><div><p className="section-kicker">{ar ? "من الكتالوج المنشور" : "FROM THE PUBLISHED CATALOG"}</p><h2 id="recommendations-title">{ar ? "رشّح لي دورة" : "Recommend a course"}</h2></div></div><p>{ar ? "ابحثي في الدورات المنشورة الحقيقية. هذا ترشيح مبني على الكتالوج، وليس توليدًا ذكيًا لبيانات غير موجودة." : "Browse genuinely published courses. This catalogue-based suggestion does not invent or generate unavailable records."}</p><label className="nurse-ai-search"><span className="sr-only">{ar ? "ابحثي في الدورات المنشورة" : "Search published courses"}</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={ar ? "ابحثي حسب اسم الدورة أو موضوعها" : "Search by course title or topic"} /></label>
        {loadError ? <div className="nurse-ai-empty is-error" role="alert">{ar ? "تعذر تحميل الكتالوج؛ لم تُعرض بيانات تجريبية بدلًا منه." : "The catalogue could not be loaded; no sample records were substituted."}</div> : visibleCourses.length ? <div className="nurse-ai-course-list">{visibleCourses.map((course) => <article className="nurse-ai-course-card" key={course.id}><span className="nurse-ai-course-mark" aria-hidden="true">N</span><div><h3>{ar ? course.title_ar : course.title_en}</h3><p>{ar ? course.category_ar : course.category_en}</p></div><Link href={`/courses/${course.slug}`} className="text-link">{ar ? "تفاصيل الدورة" : "Course details"} <span aria-hidden="true">→</span></Link></article>)}</div> : <div className="nurse-ai-empty"><strong>{query ? (ar ? "لا توجد نتائج مطابقة" : "No matching courses") : (ar ? "لا توجد دورات منشورة متاحة الآن" : "No published courses are available yet")}</strong><span>{ar ? "سيظهر هنا محتوى الكتالوج المنشور عندما يتوفر." : "Published catalogue content will appear here when available."}</span></div>}
      </section>

      <section className="nurse-ai-section" id="learning" aria-labelledby="learning-title"><div className="nurse-ai-section-heading"><span className="nurse-ai-number">03</span><div><p className="section-kicker">{ar ? "بيانات حسابك فقط" : "YOUR ACCOUNT DATA ONLY"}</p><h2 id="learning-title">{ar ? "تابع تعلّمي" : "Track my learning"}</h2></div></div><p>{ar ? "يُعرض تقدم الدورات في لوحة حسابك. أُوقفت واجهات الامتحانات والتصحيح والشهادات حتى تكتمل مراجعة حماية الإجابات والدرجات والبيانات العامة." : "Course progress is available in your account dashboard. Exams, grading, and certificates remain unavailable until answer-key, score, and public-data protections are reviewed."}</p><Link className="button button-primary" href="/dashboard">{ar ? "عرض لوحة التعلّم" : "Open learning dashboard"}</Link></section>

      <section className="nurse-ai-section nurse-ai-chat-section" id="assistant" aria-labelledby="assistant-title"><div className="nurse-ai-section-heading"><span className="nurse-ai-number">04</span><div><p className="section-kicker">{ar ? "بانتظار اعتماد الخصوصية والمزود" : "AWAITING PRIVACY AND PROVIDER APPROVAL"}</p><h2 id="assistant-title">{ar ? "اسأل Nurse AI" : "Ask Nurse AI"}</h2></div></div><p>{ar ? "ستكون المحادثة بلغتك بعد اعتماد المزود والخصوصية والبيانات والتكلفة. لا تُرسل هذه الصفحة رسائل أو بيانات حسابك إلى أي خدمة خارجية." : "A multilingual chat can be enabled after provider, privacy, data, and cost approval. This page sends no messages or account data to an external service."}</p><label className="nurse-ai-chat-input"><span className="sr-only">{ar ? "حقل المحادثة غير متاح" : "Chat input unavailable"}</span><textarea disabled rows={3} placeholder={ar ? "المحادثة غير مفعّلة بعد" : "Chat is not enabled yet"} /></label><button className="button button-primary" type="button" disabled>{ar ? "غير متاح حاليًا" : "Currently unavailable"}</button></section>

      <p className="nurse-ai-privacy-note">{ar ? "لا تُعرض في هذه الصفحة بيانات مرضى أو سجلات تعليمية لطالب آخر. الوظائف المقيدة موضحة بدل إيهامك بأنها تعمل." : "This page does not display patient data or another learner’s records. Restricted features are identified rather than presented as functional."}</p>
    </div>
  </main>;
}
