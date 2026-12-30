"use client";

import { useActionState, useEffect, useState } from "react";
import { useLanguage } from "@/components/language-provider";
import {
  CONTACT_MESSAGE_MAX,
  CONTACT_MESSAGE_MIN,
  CONTACT_NAME_MAX,
  CONTACT_SUBJECT_MAX
} from "@/lib/contact";
import { submitContactAction, type ContactFormState } from "@/app/contact/actions";
import styles from "./contact-form.module.css";

/**
 * Public contact form. The success message renders ONLY when the server
 * action returns { ok: true } — i.e. after the row was actually stored
 * in contact_messages. Any failure keeps the typed text and shows an
 * honest error state instead of a fake confirmation.
 */
export function ContactForm() {
  const { locale } = useLanguage();
  const ar = locale === "ar";
  const [round, setRound] = useState(0);
  const [sent, setSent] = useState(false);

  if (sent) {
    return (
      <div className={styles.sent} role="status">
        <h2>{ar ? "وصلت رسالتك، شكرًا لك" : "Your message was received — thank you"}</h2>
        <p>
          {ar
            ? "حُفظت رسالتك لدى إدارة Nurse Academy وسيقرؤها فريق الإدارة. سنرد عليك على البريد الإلكتروني الذي أدخلته."
            : "Your message was stored for the Nurse Academy administrators and will be read by the admin team. We will reply to the email address you entered."}
        </p>
        <button
          type="button"
          className="button button-secondary"
          onClick={() => {
            setSent(false);
            setRound((key) => key + 1);
          }}
        >
          {ar ? "إرسال رسالة أخرى" : "Send another message"}
        </button>
      </div>
    );
  }

  // A fresh key remounts the inner form (idle state, empty fields) after
  // a successful send, so "send another" never re-submits stale data.
  return <ContactFormInner key={round} onSent={() => setSent(true)} />;
}

function ContactFormInner({ onSent }: { onSent: () => void }) {
  const { locale } = useLanguage();
  const ar = locale === "ar";
  const [state, submit, pending] = useActionState<ContactFormState, FormData>(submitContactAction, {
    ok: false,
    code: "idle"
  });
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (state.ok && state.code === "sent") onSent();
  }, [state, onSent]);

  return (
    <form action={submit} className={styles.form}>
      {state.code === "invalid" && (
        <p className={styles.error} role="alert">
          {ar
            ? "تحقق من الحقول: الاسم من حرفين إلى 100 حرف، وبريد إلكتروني صحيح، والرسالة من 10 إلى 5000 حرف."
            : "Please check the fields: name 2–100 characters, a valid email address, and a message of 10–5000 characters."}
        </p>
      )}
      {state.code === "error" && (
        <p className={styles.error} role="alert">
          {ar
            ? "تعذّر إرسال رسالتك الآن ولم تُحفظ. حاول مرة أخرى لاحقًا، أو راجع صفحة المساعدة."
            : "Your message could not be sent and was not stored. Please try again later, or see the help center."}
        </p>
      )}
      {/* Batch 31 honeypot: hidden from people (display:none, aria-hidden,
          out of tab order); bots that fill every field reveal themselves
          and the server rejects the submission. */}
      <div aria-hidden="true" style={{ display: "none" }}>
        <label>
          Website
          <input name="website" type="text" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <div className={styles.grid}>
        <label className={styles.field}>
          {ar ? "الاسم" : "Name"}
          <input name="name" type="text" required minLength={2} maxLength={CONTACT_NAME_MAX} autoComplete="name" placeholder={ar ? "اسمك الكامل" : "Your full name"} />
        </label>
        <label className={styles.field}>
          {ar ? "البريد الإلكتروني" : "Email address"}
          <input name="email" type="email" required maxLength={254} autoComplete="email" placeholder="name@example.com" dir="ltr" />
        </label>
      </div>
      <label className={styles.field}>
        {ar ? "الموضوع (اختياري)" : "Subject (optional)"}
        <input name="subject" type="text" maxLength={CONTACT_SUBJECT_MAX} placeholder={ar ? "موضوع رسالتك" : "What your message is about"} />
      </label>
      <label className={styles.field}>
        {ar ? "رسالتك" : "Your message"}
        <textarea
          name="message"
          rows={8}
          required
          minLength={CONTACT_MESSAGE_MIN}
          maxLength={CONTACT_MESSAGE_MAX}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          placeholder={ar ? "اكتب رسالتك هنا… (10 أحرف على الأقل)" : "Write your message here… (at least 10 characters)"}
        />
      </label>
      <div className={styles.meta}>
        <span>
          {message.length.toLocaleString(ar ? "ar" : "en")} / {CONTACT_MESSAGE_MAX.toLocaleString(ar ? "ar" : "en")} {ar ? "حرفًا" : "characters"}
        </span>
        <span>{ar ? "تُحفظ رسالتك لدى إدارة المنصة فقط ولا تظهر علنًا." : "Your message is stored for the platform administrators only and never appears publicly."}</span>
      </div>
      <button type="submit" className="button button-primary" disabled={pending || message.trim().length < CONTACT_MESSAGE_MIN}>
        {pending ? (ar ? "جارٍ الإرسال…" : "Sending…") : ar ? "إرسال الرسالة" : "Send message"}
      </button>
    </form>
  );
}
