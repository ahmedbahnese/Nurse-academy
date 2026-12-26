"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { parseOAuthProvider } from "@/lib/oauth";
import { createClient } from "@/lib/supabase/server";

// Batch 29 — new default domain nurseacdemy.vercel.app; the old
// nurse-academy-two.vercel.app stays live. Auth redirects use the
// origin the visitor actually came from so sessions/cookies stay on
// that domain; the env/default is only a fallback.
const FALLBACK_SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://nurseacdemy.vercel.app";
const ALLOWED_HOSTS = new Set(["nurseacdemy.vercel.app", "nurse-academy-two.vercel.app"]);

async function siteUrl() {
  const host = (await headers()).get("host")?.toLowerCase() ?? "";
  if (ALLOWED_HOSTS.has(host)) return `https://${host}`;
  if (host.startsWith("localhost") || host.startsWith("127.0.0.1")) return `http://${host}`;
  return FALLBACK_SITE_URL;
}

function text(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function safeNextPath(value: string) {
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return "/dashboard";
  return value;
}

export async function signInAction(formData: FormData) {
  const email = text(formData, "email").toLowerCase();
  const password = text(formData, "password");
  const next = safeNextPath(text(formData, "next"));
  if (!email || !password) redirect("/login?error=invalid");

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) redirect("/login?error=invalid");
  redirect(next);
}

export async function signUpAction(formData: FormData) {
  const email = text(formData, "email").toLowerCase();
  const password = text(formData, "password");
  const displayName = text(formData, "display_name").slice(0, 100);
  if (!email || !password || password.length < 8 || displayName.length < 2) {
    redirect("/signup?error=invalid");
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: new URL("/auth/callback", await siteUrl()).toString(),
      data: { display_name: displayName, preferred_language: text(formData, "preferred_language") === "en" ? "en" : "ar" }
    }
  });
  if (error) redirect("/signup?error=signup");
  if (data.session) redirect("/dashboard");
  redirect("/signup?status=check-email");
}

export async function signInWithOAuthAction(formData: FormData) {
  const mode = text(formData, "mode") === "signup" ? "signup" : "login";
  const provider = parseOAuthProvider(text(formData, "provider"));
  if (!provider) redirect(`/${mode}?error=invalid`);

  // Keep the requested destination through the provider round-trip; the
  // callback route reads ?next= and defaults to /dashboard.
  const next = safeNextPath(text(formData, "next"));
  const redirectTo = new URL("/auth/callback", await siteUrl());
  if (next !== "/dashboard") redirectTo.searchParams.set("next", next);

  // Batch 13 — account switching: the avatar menu's "switch account"
  // signs out and lands on /login?switch=1, which passes prompt through
  // so the provider shows its account chooser instead of silently
  // re-using the last signed-in account. Only the exact value is
  // honoured; anything else is ignored.
  const prompt = text(formData, "prompt") === "select_account" ? "select_account" : undefined;

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo: redirectTo.toString(), ...(prompt ? { queryParams: { prompt } } : {}) }
  });
  // The provider is not enabled in Supabase yet, or the provider itself
  // rejected the request: show the honest "not available" notice, never a
  // fake success.
  if (error || !data.url) redirect(`/${mode}?error=oauth`);
  redirect(data.url);
}

export async function signOutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}

/**
 * Batch 13 — switch account, from the avatar menu: sign out of the
 * current account and land on /login?switch=1, where the OAuth buttons
 * force the provider's account chooser (see signInWithOAuthAction).
 * Email/password sign-in on that page works as usual.
 */
export async function switchAccountAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login?switch=1");
}

export async function requestPasswordResetAction(formData: FormData) {
  const email = text(formData, "email").toLowerCase();
  if (!email) redirect("/forgot-password?error=invalid");

  const supabase = await createClient();
  // Supabase sends the email; the link returns via /auth/callback, which
  // exchanges the code and sends the user to /auth/reset-password.
  await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: new URL("/auth/callback?next=/auth/reset-password", await siteUrl()).toString()
  });
  // Always show the same message so the page never reveals whether an
  // email address is registered.
  redirect("/forgot-password?status=sent");
}

export async function updatePasswordAfterResetAction(formData: FormData) {
  await requireUser();
  const password = text(formData, "new_password");
  const confirmation = text(formData, "confirm_password");
  if (password.length < 8 || password.length > 128 || password !== confirmation) {
    redirect("/auth/reset-password?error=invalid");
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) redirect("/auth/reset-password?error=update");
  await supabase.auth.signOut();
  redirect("/login?status=password-updated");
}
