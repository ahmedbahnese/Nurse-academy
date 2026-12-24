import type { Metadata } from "next";
import Link from "next/link";
import { updateContactMessageStatusAction } from "@/app/admin/contact-messages/actions";
import { requireRole } from "@/lib/auth";
import { createPrivateMetadata } from "@/lib/seo";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = createPrivateMetadata({
  title: "رسائل التواصل الواردة",
  description: "صندوق وارد رسائل نموذج التواصل في Nurse Academy — للمسؤولين فقط.",
  path: "/admin/contact-messages"
});
export const dynamic = "force-dynamic";

type ContactMessage = {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: "new" | "read" | "archived";
  created_at: string;
};

const FILTERS = ["all", "new", "read", "archived"] as const;

/**
 * Batch 26 — admin inbox over public.contact_messages (migration
 * 20261130080000; admin-only RLS). A failed read (e.g. migration not
 * applied live yet) shows an honest error, never an empty inbox.
 */
export default async function AdminContactMessagesPage({
  searchParams
}: {
  searchParams: Promise<{ status?: string; filter?: string }>;
}) {
  const user = await requireRole("admin");
  const ar = user.preferredLanguage !== "en";
  const params = await searchParams;
  const filter = (FILTERS as readonly string[]).includes(params.filter ?? "") ? (params.filter as (typeof FILTERS)[number]) : "all";

  const supabase = await createClient();
  let query = supabase
    .from("contact_messages")
    .select("id,name,email,subject,message,status,created_at")
    .order("created_at", { ascending: false })
    .limit(200);
  if (filter !== "all") query = query.eq("status", filter);
  const [{ data, error }, { count: newCount }] = await Promise.all([
    query,
    supabase.from("contact_messages").select("id", { count: "exact", head: true }).eq("status", "new")
  ]);
  const messages = (data ?? []) as ContactMessage[];

  const statusLabel = (value: ContactMessage["status"]) =>
    ar ? { new: "جديدة", read: "مقروءة", archived: "مؤرشفة" }[value] : value;
  const filterLabel = (value: (typeof FILTERS)[number]) =>
    ar ? { all: "الكل", new: "جديدة", read: "مقروءة", archived: "مؤرشفة" }[value] : value;
  const notice =
    params.status === "saved"
      ? ar ? "تم تحديث حالة الرسالة." : "Message status updated."
      : params.status === "error"
        ? ar ? "تعذر تحديث الحالة. قد لا يكون ترحيل جدول رسائل التواصل مطبقًا بعد في قاعدة البيانات." : "Status could not be updated. The contact-messages migration may not be applied to the database yet."
        : params.status === "invalid"
          ? ar ? "بيانات غير صالحة." : "Invalid data."
          : "";

  return (
    <main className="b26-page" dir={ar ? "rtl" : "ltr"}>
      <div className="b26-shell">
        <div className="b26-heading">
          <div>
            <span className="section-kicker">{ar ? "لوحة التحكم الكاملة" : "CONTROL HUB"}</span>
            <h1>{ar ? "رسائل التواصل الواردة" : "Incoming contact messages"}</h1>
            <p>
              {ar
                ? "رسائل نموذج «تواصل معنا» من الزوار والطلاب. الرد يكون بالبريد على عنوان المرسل؛ المنصة لا ترسل بريدًا بنفسها."
                : "Messages from the public contact form. Reply by email to the sender's address; the platform itself sends no email."}
              {!error && typeof newCount === "number" && (
                <> {ar ? `الرسائل الجديدة الآن: ${newCount}.` : `New messages right now: ${newCount}.`}</>
              )}
            </p>
          </div>
          <Link className="button button-secondary button-small b26-back" href="/admin/control">
            {ar ? "عودة إلى لوحة التحكم" : "Back to control hub"}
          </Link>
        </div>

        <nav className="b26-filter-row" aria-label={ar ? "تصفية حسب الحالة" : "Filter by status"}>
          {FILTERS.map((value) => (
            <Link
              key={value}
              href={value === "all" ? "/admin/contact-messages" : `/admin/contact-messages?filter=${value}`}
              className={`b26-filter-chip${filter === value ? " is-active" : ""}`}
              aria-current={filter === value ? "page" : undefined}
            >
              {filterLabel(value)}
            </Link>
          ))}
        </nav>

        {notice && <p className="form-message" role="status">{notice}</p>}

        {error ? (
          <div className="b26-empty b26-empty-error" role="alert">
            <strong>{ar ? "تعذر تحميل رسائل التواصل" : "Contact messages could not be loaded"}</strong>
            <p>
              {ar
                ? "لم تُعرض حالة فارغة بدل البيانات غير المتاحة. تحقق أن ترحيل جدول contact_messages (20261130080000) مطبق في قاعدة البيانات، ثم حدّث الصفحة."
                : "Unavailable data is not shown as an empty inbox. Check that the contact_messages migration (20261130080000) is applied to the database, then refresh."}
            </p>
          </div>
        ) : messages.length === 0 ? (
          <div className="b26-empty">
            <strong>{ar ? "لا توجد رسائل هنا" : "No messages here"}</strong>
            <p>
              {filter === "all"
                ? ar ? "لم تصل أي رسالة من نموذج التواصل بعد." : "No contact-form message has arrived yet."
                : ar ? "لا توجد رسائل بهذه الحالة." : "No messages with this status."}
            </p>
          </div>
        ) : (
          <ul className="b26-contact-list">
            {messages.map((message) => (
              <li key={message.id} className={`b26-contact-card${message.status === "new" ? " is-new" : ""}`}>
                <div className="b26-contact-head">
                  <div>
                    <strong>{message.subject || (ar ? "بدون عنوان" : "No subject")}</strong>
                    <span>
                      {message.name} · <span dir="ltr">{message.email}</span>
                    </span>
                  </div>
                  <span className={`b26-status-pill b26-status-${message.status}`}>{statusLabel(message.status)}</span>
                </div>
                <p className="b26-contact-body">{message.message}</p>
                <div className="b26-contact-meta">
                  <time dateTime={message.created_at}>
                    {new Intl.DateTimeFormat(ar ? "ar-EG" : "en", {
                      timeZone: "Africa/Cairo",
                      dateStyle: "medium",
                      timeStyle: "short"
                    }).format(new Date(message.created_at))}
                  </time>
                </div>
                <div className="b26-contact-actions">
                  <a
                    className="button button-primary button-small"
                    href={`mailto:${message.email}?subject=${encodeURIComponent(`Re: ${message.subject || "Nurse Academy"}`)}`}
                  >
                    {ar ? "الرد بالبريد" : "Reply by email"}
                  </a>
                  {message.status !== "read" && (
                    <form action={updateContactMessageStatusAction}>
                      <input type="hidden" name="id" value={message.id} />
                      <input type="hidden" name="status" value="read" />
                      <button type="submit" className="button button-secondary button-small">
                        {ar ? "تعليم كمقروءة" : "Mark as read"}
                      </button>
                    </form>
                  )}
                  {message.status !== "archived" ? (
                    <form action={updateContactMessageStatusAction}>
                      <input type="hidden" name="id" value={message.id} />
                      <input type="hidden" name="status" value="archived" />
                      <button type="submit" className="button button-secondary button-small">
                        {ar ? "أرشفة" : "Archive"}
                      </button>
                    </form>
                  ) : (
                    <form action={updateContactMessageStatusAction}>
                      <input type="hidden" name="id" value={message.id} />
                      <input type="hidden" name="status" value="read" />
                      <button type="submit" className="button button-secondary button-small">
                        {ar ? "إلغاء الأرشفة" : "Unarchive"}
                      </button>
                    </form>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
