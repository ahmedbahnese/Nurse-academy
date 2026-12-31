"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import styles from "./nurse-ai-hub.module.css";

type Locale = "ar" | "en";
type PublishedCourse = { id: string; title_ar: string; title_en: string; slug: string; category_ar: string; category_en: string };

/**
 * Nurse AI — HONEST interface.
 *
 * Batch 33: a free provider chain (Gemini primary, Groq fallback) is
 * wired server-side in lib/nurse-ai.ts + /api/nurse-ai/chat, gated by
 * env keys. The server page passes aiEnabled only when a real key is
 * configured:
 *  - aiEnabled=false (no keys): exactly the old honest state — no chat
 *    input at all, nothing AI-generated, nothing sent externally.
 *  - aiEnabled=true: chat appears with education scope + 123 emergency
 *    disclaimer; answers come from the provider, quota-limited daily.
 * Real published courses and the static first-aid reference stay either
 * way, clearly labelled.
 */
type FirstAidEntry = { id: string; titleAr: string; titleEn: string; bodyAr: string; bodyEn: string };

const FIRST_AID: FirstAidEntry[] = [
  {
    id: "cpr",
    titleAr: "الإنعاش القلبي الرئوي — الأساسيات",
    titleEn: "CPR basics",
    bodyAr: "تأكد من استجابة الشخص وتنفسه، واتصل بالإسعاف (123) فورًا. اضغط بقوة وثبات في منتصف الصدر بمعدل 100–120 ضغطة في الدقيقة وبعمق نحو 5 سم، وواصل حتى وصول المساعدة أو استعادة التنفس.",
    bodyEn: "Check whether the person responds and is breathing, and call an ambulance (123) immediately. Press firmly in the centre of the chest at 100–120 compressions per minute, about 5 cm deep, and continue until help arrives or breathing returns."
  },
  {
    id: "choking",
    titleAr: "الاختناق (شخص واعٍ)",
    titleEn: "Choking (conscious person)",
    bodyAr: "شجّع الشخص على السعال. إذا لم يخرج العائق، وجّه 5 ضربات على الظهر بين لوحي الكتف بكف اليد، ثم 5 ضغطات بطنية (مناورة هايمليخ)، وكرّر بالتناوب. اتصل بـ 123 إذا استمر الانسداد.",
    bodyEn: "Encourage the person to cough. If the blockage stays, give 5 back blows between the shoulder blades, then 5 abdominal thrusts (Heimlich manoeuvre), and alternate. Call 123 if the blockage does not clear."
  },
  {
    id: "bleeding",
    titleAr: "إيقاف النزيف",
    titleEn: "Bleeding control",
    bodyAr: "اضغط مباشرة على الجرح بقطعة قماش نظيفة ولا ترفعها للتحقق. لا تُخرج أي جسم مغروس في الجرح، وارفع الطرف المصاب إن أمكن. اتصل بـ 123 عند النزيف الغزير أو الذي لا يتوقف.",
    bodyEn: "Press directly on the wound with a clean cloth and do not lift it to check. Do not remove any object embedded in the wound, and raise the injured limb if possible. Call 123 for heavy bleeding or bleeding that will not stop."
  },
  {
    id: "burns",
    titleAr: "الحروق",
    titleEn: "Burns",
    bodyAr: "برّد الحرق بماء جارٍ فاتر لمدة 10–20 دقيقة، ثم غطِّه بقطعة قماش نظيفة وجافة دون شد. لا تثقب الفقاعات ولا تضع معجون أسنان أو ثلجًا مباشرة. اطلب الرعاية الطبية للحروق الكبيرة أو العميقة أو في الوجه واليدين.",
    bodyEn: "Cool the burn under lukewarm running water for 10–20 minutes, then cover it loosely with a clean, dry cloth. Do not burst blisters and do not apply toothpaste or ice directly. Seek medical care for large or deep burns, or burns on the face or hands."
  },
  {
    id: "fainting",
    titleAr: "الإغماء",
    titleEn: "Fainting",
    bodyAr: "أجلس الشخص أو أرقده وارفع ساقيه قليلًا، وخفف الملابس الضيقة ووفّر هواءً نقيًا. إذا لم يستعد وعيه بسرعة أو كان تنفسه غير طبيعي، اتصل بـ 123. لا تعطِه طعامًا أو شرابًا وهو فاقد للوعي.",
    bodyEn: "Lay the person down and raise their legs slightly, loosen tight clothing and give them fresh air. If they do not recover quickly or their breathing is abnormal, call 123. Do not give food or drink while they are unconscious."
  },
  {
    id: "allergy",
    titleAr: "رد الفعل التحسسي الشديد",
    titleEn: "Severe allergic reaction",
    bodyAr: "صعوبة التنفس أو تورم الوجه والشفتين أو الانهيار علامات خطر — اتصل بـ 123 فورًا. ساعد الشخص على استخدام قلم الأدرينالين الموصوف له إن كان متاحًا، وأبقه ساكنًا ومستلقيًا حتى وصول المساعدة.",
    bodyEn: "Difficulty breathing, swelling of the face or lips, or collapse are danger signs — call 123 immediately. Help the person use their prescribed adrenaline auto-injector if one is available, and keep them still and lying down until help arrives."
  },
  {
    id: "fracture",
    titleAr: "تثبيت الكسر المشتبه به",
    titleEn: "Fracture immobilisation",
    bodyAr: "لا تحرّك الطرف المصاب دون داعٍ، وثبّته في الوضع الذي وجدته عليه بدعم ناعم. ضع كمادة باردة ملفوفة في قماش، واطلب الرعاية الطبية أو اتصل بـ 123. لا تحاول إعادة العظم إلى مكانه.",
    bodyEn: "Do not move the injured limb unnecessarily; support it in the position you found it. Apply a cold pack wrapped in cloth and seek medical care or call 123. Do not try to straighten the bone."
  },
  {
    id: "fever-child",
    titleAr: "الحمى عند الأطفال",
    titleEn: "Fever in children",
    bodyAr: "قِس الحرارة، وقدّم السوائل بانتظام وخفف الملابس. اطلب الرعاية الطبية العاجلة إذا كان عمر الطفل أقل من 3 أشهر مع حمى، أو ظهرت صعوبة تنفس أو طفح أو خمول شديد أو تشنجات أو علامات جفاف.",
    bodyEn: "Measure the temperature, offer fluids regularly and dress the child lightly. Seek urgent medical care if the child is under 3 months old with a fever, or has breathing difficulty, a rash, extreme drowsiness, a seizure, or signs of dehydration."
  }
];

const FUTURE_PLANS = [
  {
    id: "recommend",
    titleAr: "ترشيح دورات من الكتالوج المنشور",
    titleEn: "Course recommendations from the published catalogue",
    bodyAr: "اقتراح دورات منشورة فعلًا تناسب مستواك واهتمامك، دون اختراع دورات غير موجودة.",
    bodyEn: "Suggestions drawn only from courses that are actually published, matched to your level and interests — never invented courses."
  },
  {
    id: "study-help",
    titleAr: "مساعدة دراسية مبنية على محتوى الدورات",
    titleEn: "Study help grounded in course content",
    bodyAr: "إجابات وشرح مبني على محتوى الدورات التي سجّلت فيها، مع الإشارة إلى الدرس المصدر.",
    bodyEn: "Explanations and answers based on the content of the courses you are enrolled in, citing the source lesson."
  },
  {
    id: "exam-prep",
    titleAr: "التحضير للامتحانات",
    titleEn: "Exam preparation",
    bodyAr: "مراجعة وأسئلة تدريبية مرتبطة بامتحانات الدورات المنشورة، مع توضيح ما يحتاج تصحيحًا يدويًا.",
    bodyEn: "Revision and practice questions linked to the published courses' exams, noting what needs manual grading."
  }
];

type ChatTurn = { role: "user" | "assistant"; content: string };

export function NurseAiHub({ locale, courses, loadError, aiEnabled = false }: { locale: Locale; courses: PublishedCourse[]; loadError: boolean; aiEnabled?: boolean }) {
  const [chatTurns, setChatTurns] = useState<ChatTurn[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatBusy, setChatBusy] = useState(false);
  const [chatError, setChatError] = useState("");

  const sendChat = async () => {
    const message = chatInput.trim();
    if (!message || chatBusy) return;
    setChatBusy(true);
    setChatError("");
    setChatInput("");
    const history = chatTurns.slice(-6);
    setChatTurns((prev) => [...prev, { role: "user", content: message }]);
    try {
      const response = await fetch("/api/nurse-ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, history }),
      });
      const data = (await response.json().catch(() => ({}))) as { text?: string; error?: string };
      if (!response.ok || !data.text) {
        const messages: Record<string, [string, string]> = {
          quota: ["وصلت إلى الحد اليومي المجاني لمحادثات Nurse AI. جرّب غدًا.", "You reached today's free Nurse AI limit. Try tomorrow."],
          "not-configured": ["Nurse AI غير مفعّل بعد — لم يُربط مزود.", "Nurse AI is not enabled yet — no provider is connected."],
          "provider-quota": ["وصلنا إلى حد الاستخدام المجاني اليومي للذكاء الاصطناعي. جرّب غدًا.", "Today's free AI usage limit was reached. Try tomorrow."],
          "rate-limit": ["رسائل كثيرة بسرعة — انتظر دقيقة ثم أعد المحاولة.", "Too many messages quickly — wait a minute and retry."],
          "provider-failed": ["تعذر الوصول إلى مزود الذكاء الاصطناعي الآن. أعد المحاولة بعد قليل.", "The AI provider could not be reached. Try again shortly."],
          unauthenticated: ["انتهت الجلسة، سجّل الدخول مجددًا.", "Session expired, please sign in again."],
        };
        const entry = messages[data.error ?? ""] ?? ["تعذر إرسال الرسالة. أعد المحاولة.", "The message could not be sent. Try again."];
        setChatError(locale === "ar" ? entry[0] : entry[1]);
        return;
      }
      setChatTurns((prev) => [...prev, { role: "assistant", content: data.text as string }]);
    } catch {
      setChatError(locale === "ar" ? "تعذر الاتصال بالخادم. أعد المحاولة." : "Could not reach the server. Try again.");
    } finally {
      setChatBusy(false);
    }
  };
  const [query, setQuery] = useState("");
  const ar = locale === "ar";
  const visibleCourses = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase(ar ? "ar" : "en");
    if (!needle) return courses;
    return courses.filter((course) => `${ar ? course.title_ar : course.title_en} ${ar ? course.category_ar : course.category_en}`.toLocaleLowerCase(ar ? "ar" : "en").includes(needle));
  }, [ar, courses, query]);

  return <main className={styles.page} dir={ar ? "rtl" : "ltr"}>
    <div className={styles.shell}>
      <header className={styles.heading}>
        <div>
          <span className="section-kicker">NURSE ACADEMY · AI</span>
          <h1>{ar ? "Nurse AI — مساعد التعلّم" : "Nurse AI — learning assistant"}</h1>
          <p>{aiEnabled ? (ar ? "مساعد تعلّم تمريض بالذكاء الاصطناعي، مع دورات منشورة حقيقية ومرجع إسعافات أولية ثابت." : "An AI nursing-learning assistant, with real published courses and a static first-aid reference.") : (ar ? "دورات منشورة حقيقية ومرجع إسعافات أولية ثابت — بلا محادثة ذكاء اصطناعي حتى الآن." : "Real published courses and a static first-aid reference — with no AI chat yet.")}</p>
        </div>
        <Link className="button button-secondary button-small" href="/dashboard">{ar ? "العودة إلى لوحة الحساب" : "Back to account"}</Link>
      </header>

      {/* Honest status — first thing on the page, Arabic-first, bilingual. */}
      <div className={styles.statusBanner} role="status">
        {aiEnabled ? <>
          <strong>{ar ? "Nurse AI متصل بمزود مجاني — للتعليم التمريضي فقط" : "Nurse AI is connected to a free provider — nursing education only"}</strong>
          <p>{ar
            ? "المحادثة أسفل الصفحة تجيب عن أسئلة التعلّم التمريضي والتحضير للامتحانات. ليست بديلًا عن الطبيب أو الفريق المشرف، ولا تُشخّص ولا تصف جرعات أدوية. في الطوارئ اتصل بالإسعاف 123 فورًا. تُحفظ محادثاتك في حسابك، وتوجد حدود يومية مجانية."
            : "The chat below answers nursing-learning and exam-preparation questions. It is not a substitute for a doctor or the supervising team, and it does not diagnose or prescribe dosages. In an emergency call 123 immediately. Your chats are stored in your account, with a free daily limit."}</p>
        </> : <>
          <strong>{ar ? "Nurse AI غير متصل بأي مزود ذكاء اصطناعي بعد" : "Nurse AI is not connected to any AI provider yet"}</strong>
          <p>{ar
            ? "لا توجد محادثة ذكاء اصطناعي في هذه الصفحة، ولا يوجد أي محتوى مولّد بالذكاء الاصطناعي هنا. لا تُرسل هذه الصفحة رسائلك أو بيانات حسابك إلى أي خدمة خارجية. كل ما تراه أدناه محتوى ثابت مكتوب مسبقًا أو سجلات حقيقية من المنصة."
            : "There is no AI chat on this page, and nothing here is AI-generated. This page sends no messages or account data to any external service. Everything below is pre-written static content or real records from the platform."}</p>
        </>}
      </div>

      <nav className={styles.sectionNav} aria-label={ar ? "أقسام Nurse AI" : "Nurse AI sections"}>
        <a href="#courses"><span>01</span>{ar ? "الدورات المنشورة" : "Published courses"}</a>
        <a href="#first-aid"><span>02</span>{ar ? "مرجع الإسعافات الأولية" : "First-aid reference"}</a>
        <a href="#future"><span>03</span>{ar ? "ما الذي سيأتي لاحقًا" : "What comes next"}</a>
        <a href="#assistant"><span>04</span>{ar ? "المحادثة" : "Chat"}</a>
      </nav>

      <section className={styles.section} id="courses" aria-labelledby="courses-title">
        <div className={styles.sectionHeading}><span className={styles.number}>01</span><div><p className="section-kicker">{ar ? "من الكتالوج المنشور" : "FROM THE PUBLISHED CATALOGUE"}</p><h2 id="courses-title">{ar ? "الدورات المنشورة" : "Published courses"}</h2></div></div>
        <p>{ar ? "ابحث في الدورات المنشورة الحقيقية. هذه روابط إلى سجلات فعلية في الكتالوج، وليست اقتراحات مولّدة بالذكاء الاصطناعي." : "Search genuinely published courses. These are links to real catalogue records, not AI-generated suggestions."}</p>
        <label className={styles.search}>
          <span className="sr-only">{ar ? "ابحث في الدورات المنشورة" : "Search published courses"}</span>
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={ar ? "ابحث حسب اسم الدورة أو موضوعها" : "Search by course title or topic"} />
        </label>
        {loadError ? <div className={`${styles.empty} ${styles.emptyError}`} role="alert">{ar ? "تعذّر تحميل الكتالوج؛ لم تُعرض بيانات تجريبية بدلًا منه." : "The catalogue could not be loaded; no sample records were substituted."}</div> : visibleCourses.length ? <div className={styles.courseList}>{visibleCourses.map((course) => <article className={styles.courseCard} key={course.id}><span className={styles.courseMark} aria-hidden="true">N</span><div><h3>{ar ? course.title_ar : course.title_en}</h3><p>{ar ? course.category_ar : course.category_en}</p></div><Link href={`/courses/${course.slug}`} className="text-link">{ar ? "تفاصيل الدورة" : "Course details"} <span aria-hidden="true">→</span></Link></article>)}</div> : <div className={styles.empty}><strong>{query ? (ar ? "لا توجد نتائج مطابقة" : "No matching courses") : (ar ? "لا توجد دورات منشورة متاحة الآن" : "No published courses are available yet")}</strong><span>{ar ? "سيظهر هنا محتوى الكتالوج المنشور عندما يتوفر." : "Published catalogue content will appear here when available."}</span></div>}
      </section>

      <section className={styles.section} id="first-aid" aria-labelledby="first-aid-title">
        <div className={styles.sectionHeading}><span className={styles.number}>02</span><div><p className="section-kicker">{ar ? "مرجع ثابت — ليس إجابة ذكاء اصطناعي" : "STATIC REFERENCE — NOT AN AI ANSWER"}</p><h2 id="first-aid-title">{ar ? "مرجع الإسعافات الأولية" : "First-aid reference"}</h2></div></div>
        <p>{ar ? "بطاقات مرجعية ثابتة مكتوبة مسبقًا من المعرفة العامة بالإسعافات الأولية. لا تُولَّد هذه الإرشادات بواسطة ذكاء اصطناعي، ولا تُخصَّص لحالتك." : "Pre-written static reference cards from general first-aid knowledge. This guidance is not generated by AI and is not tailored to your situation."}</p>
        <div className={styles.disclaimer} role="note">
          <strong>{ar ? "تنبيه مهم" : "Important notice"}</strong>
          <p>{ar
            ? "هذا المرجع لا يغني عن الاستشارة الطبية أو الرعاية الطارئة. في حالات الطوارئ اتصل بالإسعاف على الرقم 123 (مصر). إذا كنت غير متأكد مما يجب فعله، اتصل بـ 123 أولًا."
            : "This reference does not replace professional medical advice or emergency care. In an emergency, call an ambulance on 123 (Egypt). If you are unsure what to do, call 123 first."}</p>
        </div>
        <div className={styles.firstAidGrid}>
          {FIRST_AID.map((entry) => <article className={styles.firstAidCard} key={entry.id}>
            <span className={styles.staticBadge}>{ar ? "مرجع ثابت — ليس إجابة ذكاء اصطناعي" : "Static reference — not an AI answer"}</span>
            <h3>{ar ? entry.titleAr : entry.titleEn}</h3>
            <p>{ar ? entry.bodyAr : entry.bodyEn}</p>
          </article>)}
        </div>
      </section>

      <section className={styles.section} id="future" aria-labelledby="future-title">
        <div className={styles.sectionHeading}><span className={styles.number}>03</span><div><p className="section-kicker">{ar ? "خطط مستقبلية — غير متاحة حاليًا" : "FUTURE PLANS — NOT AVAILABLE YET"}</p><h2 id="future-title">{ar ? "ما الذي ستفعله Nurse AI لاحقًا" : "What Nurse AI will do later"}</h2></div></div>
        <p>{ar ? "عند ربط مزود ذكاء اصطناعي مجاني، ستعمل Nurse AI على النحو التالي. هذه خطط مستقبلية فقط — لا شيء منها يعمل الآن، ولا يُعرض هنا أي محتوى مولّد." : "Once a free AI provider is connected, Nurse AI will work as follows. These are future plans only — none of them works yet, and no generated content is shown here."}</p>
        <div className={styles.futureGrid}>
          {FUTURE_PLANS.map((plan) => <article className={styles.futureCard} key={plan.id}>
            <span className={styles.planBadge}>{ar ? "مخطط مستقبلي — غير متاح حاليًا" : "Future plan — not available yet"}</span>
            <h3>{ar ? plan.titleAr : plan.titleEn}</h3>
            <p>{ar ? plan.bodyAr : plan.bodyEn}</p>
          </article>)}
        </div>
      </section>

      <section className={styles.section} id="learning" aria-labelledby="learning-title">
        <div className={styles.sectionHeading}><span className={styles.number}>04</span><div><p className="section-kicker">{ar ? "بيانات حسابك فقط" : "YOUR ACCOUNT DATA ONLY"}</p><h2 id="learning-title">{ar ? "تابع تعلّمي" : "Track my learning"}</h2></div></div>
        <p>{ar ? "يُعرض تقدم دوراتك ونتائج امتحاناتك وشهاداتك في لوحة حسابك." : "Your course progress, exam results and certificates are shown in your account dashboard."}</p>
        <Link className="button button-primary" href="/dashboard">{ar ? "عرض لوحة التعلّم" : "Open learning dashboard"}</Link>
      </section>

      <section className={styles.section} id="opportunities" aria-labelledby="opportunities-title">
        <div className={styles.sectionHeading}><span className={styles.number}>05</span><div><p className="section-kicker">{ar ? "مصادر موثقة فقط" : "VERIFIED SOURCES ONLY"}</p><h2 id="opportunities-title">{ar ? "الفرص" : "Opportunities"}</h2></div></div>
        <p>{ar ? "المنح والتدريب والدورات الخارجية المنشورة تظهر في صفحة الفرص. لا تُعرض فرص أو مواعيد تجريبية." : "Published scholarships, training and external courses appear on the opportunities page. No sample opportunities or deadlines are shown."}</p>
        <Link className="button button-secondary" href="/opportunities">{ar ? "عرض الفرص المنشورة" : "View published opportunities"}</Link>
      </section>

      {/* Chat input exists ONLY when a provider key is configured
          (aiEnabled from the server page). Without keys there is no
          input at all — deliberately removed, not disabled. */}
      <section className={styles.section} id="assistant" aria-labelledby="assistant-title">
        <div className={styles.sectionHeading}><span className={styles.number}>06</span><div><p className="section-kicker">{aiEnabled ? (ar ? "مزود مجاني متصل" : "FREE PROVIDER CONNECTED") : (ar ? "غير متصل بأي مزود" : "NO PROVIDER CONNECTED")}</p><h2 id="assistant-title">{ar ? "محادثة Nurse AI" : "Nurse AI chat"}</h2></div></div>
        {aiEnabled ? <>
          <p>{ar ? "اسأل عن مفاهيم التمريض والإجراءات والتحضير للامتحانات. تعليم فقط — لا تشخيص ولا جرعات، وفي الطوارئ اتصل بـ 123." : "Ask about nursing concepts, procedures and exam preparation. Education only — no diagnosis or dosages, and in an emergency call 123."}</p>
          {chatTurns.length > 0 && (
            <div className={styles.chatLog} aria-live="polite">
              {chatTurns.map((turn, index) => (
                <div key={index} className={`${styles.chatBubble} ${turn.role === "user" ? styles.chatUser : styles.chatAssistant}`}>{turn.content}</div>
              ))}
              {chatBusy && <div className={`${styles.chatBubble} ${styles.chatAssistant}`}>{ar ? "جارٍ التفكير…" : "Thinking…"}</div>}
            </div>
          )}
          {chatError && <p className={styles.chatError} role="alert">{chatError}</p>}
          <form className={styles.chatForm} onSubmit={(event) => { event.preventDefault(); void sendChat(); }}>
            <label className="sr-only" htmlFor="nurse-ai-input">{ar ? "سؤالك لـ Nurse AI" : "Your question for Nurse AI"}</label>
            <textarea
              id="nurse-ai-input"
              value={chatInput}
              onChange={(event) => setChatInput(event.target.value)}
              maxLength={2000}
              rows={3}
              placeholder={ar ? "مثال: اشرح خطوات قياس العلامات الحيوية" : "Example: explain the steps of measuring vital signs"}
            />
            <button className="button button-primary" type="submit" disabled={chatBusy || !chatInput.trim()}>
              {chatBusy ? (ar ? "جارٍ الإرسال…" : "Sending…") : (ar ? "إرسال" : "Send")}
            </button>
          </form>
        </> : <>
          <p>{ar ? "لا توجد محادثة هنا بعد. لا يوجد حقل إدخال لأن لا شيء يجيب — لم يُربط مزود ذكاء اصطناعي، ولم يُرسَل أي سؤال إلى أي خدمة خارجية." : "There is no chat here yet. There is no input box because nothing would answer — no AI provider is connected, and no question is sent to any external service."}</p>
          <div className={styles.empty}><strong>{ar ? "المحادثة غير مفعّلة" : "Chat is not enabled"}</strong><span>{ar ? "ستظهر المحادثة هنا فقط بعد ربط مزود ذكاء اصطناعي مجاني واعتماد الخصوصية." : "Chat will appear here only after a free AI provider is connected and privacy is approved."}</span></div>
        </>}
      </section>

      <p className={styles.privacyNote}>{ar ? "لا تُعرض في هذه الصفحة بيانات مرضى أو سجلات تعليمية لطالب آخر. الوظائف المقيدة موضحة بدل إيهامك بأنها تعمل." : "This page does not display patient data or another learner’s records. Restricted features are identified rather than presented as functional."}</p>
    </div>
  </main>;
}
