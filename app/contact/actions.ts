"use server";

import { createClient } from "@/lib/supabase/server";
import {
  CONTACT_EMAIL_MAX,
  CONTACT_MESSAGE_MAX,
  CONTACT_MESSAGE_MIN,
  CONTACT_NAME_MAX,
  CONTACT_NAME_MIN,
  CONTACT_SUBJECT_MAX
} from "@/lib/contact";

export type ContactFormState = { ok: boolean; code: "idle" | "sent" | "invalid" | "error" };

function text(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

/**
 * Stores one contact message. Returns { ok: true } ONLY after the row
 * was actually inserted — the form must never show "message sent"
 * without a stored row. Any failure returns { ok: false } and the form
 * shows an honest error state instead.
 */
export async function submitContactAction(
  _prevState: ContactFormState,
  formData: FormData
): Promise<ContactFormState> {
  const name = text(formData, "name");
  const email = text(formData, "email");
  const subject = text(formData, "subject");
  const message = text(formData, "message");

  if (
    name.length < CONTACT_NAME_MIN ||
    name.length > CONTACT_NAME_MAX ||
    email.length < 3 ||
    email.length > CONTACT_EMAIL_MAX ||
    !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ||
    subject.length > CONTACT_SUBJECT_MAX ||
    message.length < CONTACT_MESSAGE_MIN ||
    message.length > CONTACT_MESSAGE_MAX
  ) {
    return { ok: false, code: "invalid" };
  }

  let supabase;
  try {
    supabase = await createClient();
  } catch {
    return { ok: false, code: "error" };
  }

  // The anon INSERT policy (contact_messages_public_insert) allows this
  // insert for visitors and signed-in users alike. Until migration
  // 20261130080000 is applied live, this fails with a 42501/42P01-style
  // error and the form honestly reports the failure.
  const { error } = await supabase.from("contact_messages").insert({
    name,
    email,
    subject,
    message
  });
  if (error) return { ok: false, code: "error" };

  return { ok: true, code: "sent" };
}
