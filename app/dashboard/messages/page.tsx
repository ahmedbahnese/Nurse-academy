import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createSeoMetadata } from "@/lib/seo";
import { createConversationAction } from "./actions";
import { getConversationPeers, getMyConversationIds, listEligibleRecipients, type EligibleRecipient } from "./scope";
import { MessagesInbox, type InboxConversation } from "@/components/messages-inbox";

export const metadata: Metadata = createSeoMetadata({
  title: "الرسائل",
  description: "رسائلك الداخلية في Nurse Academy مع مدرّسي دوراتك وإدارة المنصة.",
  path: "/dashboard/messages",
  index: false,
  follow: false
});
export const dynamic = "force-dynamic";

const roleLabelAr: Record<string, string> = { student: "طالب", teacher: "مدرّس", admin: "مسؤول" };
const roleLabelEn: Record<string, string> = { student: "Student", teacher: "Teacher", admin: "Admin" };

export default async function MessagesPage({
  searchParams
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const user = await requireUser();
  const ar = user.preferredLanguage !== "en";
  const params = await searchParams;
  const status = params.status ?? "";

  const supabase = await createClient();
  const myIds = await getMyConversationIds(supabase, user.id);

  let conversations: InboxConversation[] = [];
  let loadError = false;
  let recipients: EligibleRecipient[] = [];
  if (myIds.length > 0) {
    const [
      { data: conversationRows, error: conversationError },
      { data: participantRows, error: participantError },
      { data: messageRows, error: messageError },
      recipientRows
    ] = await Promise.all([
      supabase
        .from("conversations")
        .select("id,course_id,created_at")
        .in("id", myIds)
        .order("created_at", { ascending: false })
        .limit(100),
      supabase
        .from("conversation_participants")
        .select("conversation_id,user_id")
        .in("conversation_id", myIds)
        .limit(5000),
      supabase
        .from("messages")
        .select("conversation_id,sender_id,body,created_at,is_read")
        .in("conversation_id", myIds)
        .order("created_at", { ascending: false })
        .limit(1000),
      listEligibleRecipients(supabase)
    ]);
    recipients = recipientRows;
    loadError = Boolean(conversationError || participantError || messageError);

    const nameByUserId = new Map(recipients.map((r) => [r.userId, r.displayName]));
    const courseIds = [...new Set((conversationRows ?? []).map((c) => c.course_id as string | null).filter(Boolean))] as string[];
    const { data: courseRows } = courseIds.length
      ? await supabase.from("courses").select("id,title_ar,title_en").in("id", courseIds).limit(100)
      : { data: [] };
    const courseTitleById = new Map(
      (courseRows ?? []).map((c) => [c.id as string, ar ? (c.title_ar as string) : (c.title_en as string)])
    );

    const participantsByConversation = new Map<string, string[]>();
    for (const row of participantRows ?? []) {
      const list = participantsByConversation.get(row.conversation_id as string) ?? [];
      list.push(row.user_id as string);
      participantsByConversation.set(row.conversation_id as string, list);
    }

    const latestByConversation = new Map<string, { body: string; createdAt: string; senderId: string }>();
    const unreadByConversation = new Map<string, number>();
    for (const row of messageRows ?? []) {
      const id = row.conversation_id as string;
      if (!latestByConversation.has(id)) {
        latestByConversation.set(id, { body: row.body as string, createdAt: row.created_at as string, senderId: row.sender_id as string });
      }
      if ((row.sender_id as string) !== user.id && (row.is_read as boolean) === false) {
        unreadByConversation.set(id, (unreadByConversation.get(id) ?? 0) + 1);
      }
    }

    // Names come from the messageable-users RPC; if a partner is no
    // longer messageable (e.g. enrollment ended), resolve just that
    // conversation's peers directly instead of showing a blank name.
    const missingNameConversations = (conversationRows ?? []).filter((c) =>
      (participantsByConversation.get(c.id as string) ?? [])
        .filter((id) => id !== user.id)
        .some((id) => !nameByUserId.has(id))
    );
    for (const conversation of missingNameConversations) {
      const peers = await getConversationPeers(supabase, conversation.id as string);
      for (const peer of peers) nameByUserId.set(peer.userId, peer.displayName);
    }

    conversations = (conversationRows ?? []).map((c) => {
      const id = c.id as string;
      const others = (participantsByConversation.get(id) ?? []).filter((pid) => pid !== user.id);
      const latest = latestByConversation.get(id);
      return {
        id,
        peerNames: others.map((pid) => nameByUserId.get(pid) ?? (ar ? "مستخدم" : "User")),
        courseTitle: (c.course_id as string | null) ? (courseTitleById.get(c.course_id as string) ?? null) : null,
        latestBody: latest?.body ?? null,
        latestAt: latest?.createdAt ?? (c.created_at as string),
        latestFromMe: latest ? latest.senderId === user.id : false,
        unreadCount: unreadByConversation.get(id) ?? 0
      };
    });
  } else {
    recipients = await listEligibleRecipients(supabase);
  }

  const statusNotice =
    status === "forbidden"
      ? ar ? "لا يمكنك مراسلة هذا المستخدم ضمن نطاق حسابك." : "You cannot message this user within your account's scope."
      : status === "invalid"
        ? ar ? "اختر مستلمًا صحيحًا لبدء محادثة." : "Choose a valid recipient to start a conversation."
        : status === "error"
          ? ar ? "تعذّر إنشاء المحادثة. حاول مرة أخرى." : "The conversation could not be created. Please try again."
          : null;

  return <div className="student-support-page" dir={ar ? "rtl" : "ltr"}>
    <Link href="/dashboard" className="student-support-back">{ar ? "← العودة إلى لوحة الحساب" : "← Back to account dashboard"}</Link>

    <div className="student-support-page-card">
      <span className="student-overline">{ar ? "الرسائل" : "MESSAGES"}</span>
      <h1>{ar ? "الرسائل" : "Messages"}</h1>
      <p>{ar
        ? "راسل مدرّسي دوراتك المسجّل فيها، أو زملاءك من فريق الأكاديمية نفسها، أو إدارة المنصة. لا تظهر هنا إلا المحادثات المسموح بها لحسابك."
        : "Message the teachers of your enrolled courses, staff of your academy, or the platform administrators. Only conversations allowed for your account appear here."}</p>

      {statusNotice && <p role="alert" style={{ color: "#8f2f2f" }}>{statusNotice}</p>}

      {recipients.length > 0 ? (
        <form action={createConversationAction} style={{ display: "grid", gap: "10px", marginTop: "16px" }}>
          <label htmlFor="recipient" style={{ fontSize: "13px", fontWeight: 700 }}>
            {ar ? "بدء محادثة جديدة" : "Start a new conversation"}
          </label>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <select id="recipient" name="recipient" required style={{ flex: "1 1 260px", minHeight: "42px", padding: "9px 12px", border: "1px solid var(--line)", borderRadius: "10px", color: "var(--ink)", background: "var(--surface)" }}>
              <option value="">{ar ? "اختر المستلم…" : "Choose a recipient…"}</option>
              {recipients.map((recipient) => {
                const courseTitle = recipient.courseId
                  ? (ar ? recipient.courseTitleAr : recipient.courseTitleEn)
                  : null;
                const roles = recipient.roles.map((role) => (ar ? roleLabelAr[role] : roleLabelEn[role])).join("، ");
                return <option key={`${recipient.userId}|${recipient.courseId ?? ""}`} value={`${recipient.userId}|${recipient.courseId ?? ""}`}>
                  {recipient.displayName}{roles ? ` — ${roles}` : ""}{courseTitle ? ` — ${courseTitle}` : ""}
                </option>;
              })}
            </select>
            <button type="submit" className="student-primary-button">{ar ? "بدء المحادثة" : "Start conversation"}</button>
          </div>
          <small style={{ color: "var(--muted)", lineHeight: 1.7 }}>
            {ar
              ? "تظهر فقط الأشخاص المسموح بمراسلتهم: مدرّسو دوراتك، وطلاب دوراتك إن كنت مدرّسًا، وفريق أكاديميتك، وإدارة المنصة."
              : "Only people you are allowed to message are listed: your course teachers, your course students if you teach, your academy staff, and platform administrators."}
          </small>
        </form>
      ) : (
        <p style={{ color: "var(--muted)", lineHeight: 1.7 }}>
          {ar ? "لا يوجد حاليًا أشخاص يمكنك مراسلتهم. سجّل في دورة أولًا لمراسلة مدرّسها." : "There is currently nobody you can message. Enroll in a course first to message its teacher."}
        </p>
      )}
    </div>

    {loadError ? (
      <div className="student-support-page-card" style={{ marginTop: "18px" }}>
        <p>{ar ? "تعذّر تحميل محادثاتك. حاول مرة أخرى لاحقًا." : "Your conversations could not be loaded. Please try again later."}</p>
      </div>
    ) : (
      <div style={{ marginTop: "18px" }}>
        <MessagesInbox conversations={conversations} locale={user.preferredLanguage} />
      </div>
    )}
  </div>;
}
