"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

/**
 * Batch 26 — admin inbox for public contact-form messages.
 * Backed by public.contact_messages + its admin-only RLS policies
 * (migration 20261130080000_contact_messages.sql: admin SELECT/UPDATE/
 * DELETE via private.is_admin()). Only the status transitions the schema
 * allows (new/read/archived) are exposed; replying happens by email to
 * the stored sender address (mailto link in the UI) — no email is sent
 * by the platform. If the migration is not applied live yet, the update
 * errors and the page reports it honestly instead of pretending success.
 */

const STATUSES = ["new", "read", "archived"] as const;
type ContactStatus = (typeof STATUSES)[number];

function validUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export async function updateContactMessageStatusAction(formData: FormData) {
  await requireRole("admin");
  const id = typeof formData.get("id") === "string" ? String(formData.get("id")).trim() : "";
  const status = typeof formData.get("status") === "string" ? String(formData.get("status")).trim() : "";
  if (!validUuid(id) || !(STATUSES as readonly string[]).includes(status)) {
    redirect("/admin/contact-messages?status=invalid");
  }
  const supabase = await createClient();
  const { error } = await supabase
    .from("contact_messages")
    .update({ status: status as ContactStatus })
    .eq("id", id);
  revalidatePath("/admin/contact-messages");
  revalidatePath("/admin/control");
  redirect(`/admin/contact-messages?status=${error ? "error" : "saved"}`);
}
