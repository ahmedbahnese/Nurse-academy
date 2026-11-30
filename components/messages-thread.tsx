"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import styles from "./messages.module.css";
import { sendMessageAction } from "@/app/dashboard/messages/actions";

/**
 * Conversation thread (client). Renders only messages the server page
 * loaded after verifying participation; sending goes through
 * sendMessageAction, which re-verifies participation server-side on
 * every write. The typed text is kept on error so a failed send never
 * loses the message.
 */
export type ThreadMessage = {
  id: string;
  senderId: string;
  body: string;
  createdAt: string;
};

export function MessagesThread({
  conversationId,
  myId,
  peerNames,
  courseTitle,
  messages,
  locale
}: {
  conversationId: string;
  myId: string;
  peerNames: string[];
  courseTitle: string | null;
  messages: ThreadMessage[];
  locale: "ar" | "en";
}) {
  const ar = locale === "ar";
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages.length]);

  function formatTime(value: string) {
    try {
      return new Intl.DateTimeFormat(ar ? "ar-EG" : "en-GB", {
        dateStyle: "medium",
        timeStyle: "short"
      }).format(new Date(value));
    } catch {
      return value;
    }
  }

  function send() {
    const trimmed = body.trim();
    if (!trimmed || isPending) return;
    setError(null);
    startTransition(async () => {
      const formData = new FormData();
      formData.append("conversation_id", conversationId);
      formData.append("body", trimmed);
      const result = await sendMessageAction(formData);
      if (result.ok) {
        setBody("");
      } else {
        setError(result.message ?? (ar ? "تعذّر إرسال الرسالة." : "The message could not be sent."));
      }
    });
  }

  const title = peerNames.length > 0 ? peerNames.join("، ") : (ar ? "محادثة" : "Conversation");

  return <div className={styles.thread}>
    <div className={styles.threadHeader}>
      <span className={styles.inboxAvatar} aria-hidden="true">{(peerNames[0] ?? "?").trim().charAt(0) || "؟"}</span>
      <div>
        <h1>{title}</h1>
        {courseTitle && <p>{courseTitle}</p>}
      </div>
    </div>

    <div className={styles.messageList} ref={listRef}>
      {messages.length === 0 ? (
        <p className={styles.threadEmpty}>{ar
          ? "لا توجد رسائل بعد. اكتب أول رسالة أدناه."
          : "No messages yet. Write the first message below."}</p>
      ) : (
        messages.map((message) => {
          const mine = message.senderId === myId;
          return <div key={message.id} className={mine ? styles.messageMine : styles.messageTheirs}>
            <p>{message.body}</p>
            <time dateTime={message.createdAt}>{formatTime(message.createdAt)}</time>
          </div>;
        })
      )}
    </div>

    {error && <p className={styles.sendError} role="alert">{error}</p>}

    <div className={styles.composer}>
      <label htmlFor="message-body" className={styles.composerLabel}>
        {ar ? "اكتب رسالتك" : "Write your message"}
      </label>
      <textarea
        id="message-body"
        value={body}
        onChange={(event) => setBody(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            send();
          }
        }}
        rows={3}
        maxLength={5000}
        placeholder={ar ? "اكتب رسالتك هنا…" : "Write your message here…"}
        disabled={isPending}
      />
      <div className={styles.composerRow}>
        <small>{ar ? "الرسائل محفوظة داخل المنصة فقط، ولا يراها إلا طرفا المحادثة." : "Messages stay inside the platform and are visible only to the two participants."}</small>
        <button type="button" className={styles.sendButton} onClick={send} disabled={isPending || !body.trim()}>
          {isPending ? (ar ? "جارٍ الإرسال…" : "Sending…") : (ar ? "إرسال" : "Send")}
        </button>
      </div>
    </div>
  </div>;
}
