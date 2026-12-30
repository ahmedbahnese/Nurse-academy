"use server";

import { headers } from "next/headers";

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

/**
 * Batch 31 spam throttle: in-memory sliding window, max 5 submissions
 * per 10 minutes per IP and per email. Per-instance only (serverless
 * instances do not share this map) — a speed bump against naive
 * flooding, not a distributed rate limiter. Entries are pruned on use.
 */
const RATE_LIMIT_MAX = 5;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const rateLimitHits = new Map<string, number[]>();

function rateLimited(key: string, now: number): boolean {
  const hits = (rateLimitHits.get(key) ?? []).filter((at) => now - at < RATE_LIMIT_WINDOW_MS);
  if (hits.length >= RATE_LIMIT_MAX) {
    rateLimitHits.set(key, hits);
    return true;
  }
  hits.push(now);
  rateLimitHits.set(key, hits);
  return false;
}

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

  // Honeypot (Batch 31): the hidden "website" field is never filled by
  // a person. Reuse the honest generic error code — no row is stored.
  if (text(formData, "website")) {
    return { ok: false, code: "error" };
  }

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

  // Rate limit (Batch 31): checked after validation, before insert.
  // Reuses the honest generic error code; no row is stored.
  const now = Date.now();
  const headerList = await headers();
  const ip =
    headerList.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    headerList.get("x-real-ip")?.trim() ||
    "unknown";
  if (rateLimited(`ip:${ip}`, now) || rateLimited(`email:${email.toLowerCase()}`, now)) {
    return { ok: false, code: "error" };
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
