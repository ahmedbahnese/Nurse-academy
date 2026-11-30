import Link from "next/link";
import styles from "./messages.module.css";

/**
 * Inbox list (presentational — the server page already fetched everything
 * for the signed-in user; no data is fetched here). Shows only the user's
 * own conversations, newest first, with the latest message preview and
 * an honest unread count (messages from the other side, is_read false).
 */
export type InboxConversation = {
  id: string;
  peerNames: string[];
  courseTitle: string | null;
  latestBody: string | null;
  latestAt: string;
  latestFromMe: boolean;
  unreadCount: number;
};

export function MessagesInbox({
  conversations,
  locale
}: {
  conversations: InboxConversation[];
  locale: "ar" | "en";
}) {
  const ar = locale === "ar";

  function formatDate(value: string) {
    try {
      return new Intl.DateTimeFormat(ar ? "ar-EG" : "en-GB", {
        dateStyle: "medium",
        timeStyle: "short"
      }).format(new Date(value));
    } catch {
      return value;
    }
  }

  if (conversations.length === 0) {
    return <div className={styles.empty}>
      <span aria-hidden="true">✉️</span>
      <p>{ar
        ? "لا توجد محادثات بعد. ابدأ محادثة جديدة مع مدرّس دورة مسجّل فيها، أو مع فريق أكاديميتك، أو مع إدارة المنصة."
        : "No conversations yet. Start a new one with a teacher of a course you are enrolled in, your academy staff, or the platform administrators."}</p>
    </div>;
  }

  return <ul className={styles.inboxList}>
    {conversations.map((conversation) => (
      <li key={conversation.id} className={conversation.unreadCount > 0 ? styles.inboxItemUnread : styles.inboxItem}>
        <Link href={`/dashboard/messages/${conversation.id}`} className={styles.inboxLink}>
          <span className={styles.inboxAvatar} aria-hidden="true">
            {(conversation.peerNames[0] ?? "?").trim().charAt(0) || "؟"}
          </span>
          <span className={styles.inboxMain}>
            <span className={styles.inboxTop}>
              <strong>{conversation.peerNames.join("، ") || (ar ? "محادثة" : "Conversation")}</strong>
              <time dateTime={conversation.latestAt}>{formatDate(conversation.latestAt)}</time>
            </span>
            {conversation.courseTitle && <span className={styles.inboxCourse}>{conversation.courseTitle}</span>}
            <span className={styles.inboxPreview}>
              {conversation.latestBody
                ? `${conversation.latestFromMe ? (ar ? "أنت: " : "You: ") : ""}${conversation.latestBody}`
                : (ar ? "لا توجد رسائل بعد." : "No messages yet.")}
            </span>
          </span>
          {conversation.unreadCount > 0 && (
            <span className={styles.unreadBadge} aria-label={ar ? `${conversation.unreadCount} رسائل غير مقروءة` : `${conversation.unreadCount} unread messages`}>
              {conversation.unreadCount}
            </span>
          )}
        </Link>
      </li>
    ))}
  </ul>;
}
