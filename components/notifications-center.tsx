"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import styles from "./notifications-center.module.css";
import {
  markAllNotificationsReadAction,
  markNotificationReadAction
} from "@/app/dashboard/notifications/actions";

/**
 * Notifications center (client). Renders only rows the server page
 * already fetched for the signed-in user — no data is fetched here.
 * Filters are server-side (?filter=all|unread|read) so the list always
 * reflects the real table; mark-read is optimistic locally and confirmed
 * by the server action (which revalidates the page).
 *
 * Confirmed columns only (20261124101500): id, title_ar, title_en,
 * body_ar, body_en, read_at (null = unread), created_at. There is no
 * category/type column, so no type filter is offered.
 */
export type NotificationItem = {
  id: string;
  title_ar: string;
  title_en: string;
  body_ar: string;
  body_en: string;
  read_at: string | null;
  created_at: string;
};

export function NotificationsCenter({
  notifications,
  filter,
  unreadCount,
  locale
}: {
  notifications: NotificationItem[];
  filter: "all" | "unread" | "read";
  unreadCount: number;
  locale: "ar" | "en";
}) {
  const ar = locale === "ar";
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [markAllPending, setMarkAllPending] = useState(false);
  const [locallyRead, setLocallyRead] = useState<Set<string>>(new Set());
  const [, startTransition] = useTransition();
  const [actionError, setActionError] = useState<string | null>(null);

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

  function markRead(id: string) {
    setActionError(null);
    setLocallyRead((prev) => new Set(prev).add(id));
    setPendingId(id);
    startTransition(async () => {
      const formData = new FormData();
      formData.append("notification_id", id);
      const result = await markNotificationReadAction(formData);
      setPendingId(null);
      if (!result.ok) {
        setLocallyRead((prev) => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
        setActionError(result.message ?? (ar ? "تعذّر تحديث الإشعار." : "The notification could not be updated."));
      }
    });
  }

  function markAllRead() {
    setActionError(null);
    setMarkAllPending(true);
    setLocallyRead(new Set(notifications.map((item) => item.id)));
    startTransition(async () => {
      const result = await markAllNotificationsReadAction();
      setMarkAllPending(false);
      if (!result.ok) {
        setLocallyRead(new Set());
        setActionError(result.message ?? (ar ? "تعذّر تحديث الإشعارات." : "Notifications could not be updated."));
      }
    });
  }

  const filters: Array<{ key: "all" | "unread" | "read"; label: string; href: string }> = [
    { key: "all", label: ar ? "الكل" : "All", href: "/dashboard/notifications" },
    { key: "unread", label: ar ? `غير المقروءة (${unreadCount})` : `Unread (${unreadCount})`, href: "/dashboard/notifications?filter=unread" },
    { key: "read", label: ar ? "المقروءة" : "Read", href: "/dashboard/notifications?filter=read" }
  ];

  return <div className={styles.page}>
    <div className={styles.header}>
      <div>
        <span className="student-overline">{ar ? "الإشعارات" : "NOTIFICATIONS"}</span>
        <h1>{ar ? "الإشعارات" : "Notifications"}</h1>
        <p>{ar
          ? "تصلك هنا إشعارات تأكيد التسجيل في الدورات، والدروس الجديدة في دوراتك، ونتائج الامتحانات، والشهادات الصادرة لك."
          : "Enrollment confirmations, new lessons in your courses, exam results, and certificates issued to you appear here."}</p>
      </div>
      {unreadCount > 0 && <button type="button" className={styles.markAll} onClick={markAllRead} disabled={markAllPending}>
        {markAllPending ? (ar ? "جارٍ التحديث…" : "Updating…") : (ar ? "تعليم الكل كمقروء" : "Mark all as read")}
      </button>}
    </div>

    <div className={styles.filters} role="group" aria-label={ar ? "تصفية الإشعارات" : "Filter notifications"}>
      {filters.map((item) => <Link key={item.key} href={item.href} aria-current={filter === item.key ? "true" : undefined} className={filter === item.key ? styles.filterActive : styles.filter}>{item.label}</Link>)}
    </div>

    {actionError && <p className={styles.error} role="alert">{actionError}</p>}

    {notifications.length === 0 ? (
      <div className={styles.empty}>
        <span aria-hidden="true">🔔</span>
        <p>{filter === "unread"
          ? (ar ? "لا توجد إشعارات غير مقروءة." : "No unread notifications.")
          : filter === "read"
            ? (ar ? "لا توجد إشعارات مقروءة بعد." : "No read notifications yet.")
            : (ar ? "لا توجد إشعارات بعد. ستظهر هنا إشعارات دوراتك وامتحاناتك وشهاداتك." : "No notifications yet. Notifications about your courses, exams, and certificates will appear here.")}</p>
      </div>
    ) : (
      <ul className={styles.list}>
        {notifications.map((item) => {
          const isRead = item.read_at !== null || locallyRead.has(item.id);
          const title = ar ? item.title_ar : item.title_en;
          const body = ar ? item.body_ar : item.body_en;
          return <li key={item.id} className={isRead ? styles.itemRead : styles.itemUnread}>
            <span className={styles.dot} aria-hidden="true" />
            <div className={styles.itemBody}>
              <strong>{title}</strong>
              {body && <p>{body}</p>}
              <time dateTime={item.created_at}>{formatDate(item.created_at)}</time>
            </div>
            {!isRead && <button
              type="button"
              className={styles.markRead}
              onClick={() => markRead(item.id)}
              disabled={pendingId === item.id}
            >
              {pendingId === item.id ? (ar ? "جارٍ…" : "…") : (ar ? "تعليم كمقروء" : "Mark as read")}
            </button>}
          </li>;
        })}
      </ul>
    )}
  </div>;
}
