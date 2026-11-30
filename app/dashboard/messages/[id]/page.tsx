import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createSeoMetadata } from "@/lib/seo";
import { getConversationPeers, isParticipant } from "../scope";
import { MessagesThread, type ThreadMessage } from "@/components/messages-thread";

export const metadata: Metadata = createSeoMetadata({
  title: "المحادثة",
  description: "محادثة داخلية في Nurse Academy.",
  path: "/dashboard/messages",
  index: false,
  follow: false
});
export const dynamic = "force-dynamic";

export default async function MessageThreadPage({
  params
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireUser();
  const ar = user.preferredLanguage !== "en";
  const { id: conversationId } = await params;
  const validId = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(conversationId);

  const supabase = await createClient();

  // Participation is verified server-side on EVERY read. notFound() is
  // used for both "missing" and "not a participant" so an outsider
  // cannot tell whether the conversation exists.
  if (!validId || !(await isParticipant(supabase, user.id, conversationId))) notFound();

  const { data: conversation } = await supabase
    .from("conversations")
    .select("id,course_id,created_at")
    .eq("id", conversationId)
    .maybeSingle();
  if (!conversation) notFound();

  const [{ data: messageRows }, peers] = await Promise.all([
    supabase
      .from("messages")
      .select("id,sender_id,body,created_at,is_read")
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: true })
      .limit(500),
    getConversationPeers(supabase, conversationId)
  ]);

  let courseTitle: string | null = null;
  if (conversation.course_id) {
    const { data: course } = await supabase
      .from("courses")
      .select("title_ar,title_en")
      .eq("id", conversation.course_id as string)
      .maybeSingle();
    if (course) courseTitle = ar ? (course.title_ar as string) : (course.title_en as string);
  }

  // Mark the other side's unread messages as read. RLS allows this only
  // for a non-sender participant, and the DB trigger allows ONLY the
  // is_read flag to change — bodies can never be rewritten this way.
  await supabase
    .from("messages")
    .update({ is_read: true })
    .eq("conversation_id", conversationId)
    .neq("sender_id", user.id)
    .is("is_read", false);

  const messages: ThreadMessage[] = (messageRows ?? []).map((row) => ({
    id: row.id as string,
    senderId: row.sender_id as string,
    body: row.body as string,
    createdAt: row.created_at as string
  }));

  return <div className="student-support-page" dir={ar ? "rtl" : "ltr"}>
    <Link href="/dashboard/messages" className="student-support-back">{ar ? "← العودة إلى الرسائل" : "← Back to messages"}</Link>
    <MessagesThread
      conversationId={conversationId}
      myId={user.id}
      peerNames={peers.map((peer) => peer.displayName)}
      courseTitle={courseTitle}
      messages={messages}
      locale={user.preferredLanguage}
    />
  </div>;
}
