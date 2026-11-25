"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

function field(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export async function saveAccountProfileAction(formData: FormData): Promise<{ ok: boolean }> {
  const user = await requireUser();
  const displayName = field(formData, "display_name").trim().slice(0, 80);
  const preferredLanguage = field(formData, "preferred_language");
  if (displayName.length < 2 || (preferredLanguage !== "ar" && preferredLanguage !== "en")) return { ok: false };

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ display_name: displayName, preferred_language: preferredLanguage })
    .eq("id", user.id);
  if (error) return { ok: false };

  revalidatePath("/account/settings");
  revalidatePath("/dashboard");
  return { ok: true };
}

export async function updatePreferredLanguageAction(language: "ar" | "en"): Promise<boolean> {
  const user = await requireUser();
  if (language !== "ar" && language !== "en") return false;

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ preferred_language: language })
    .eq("id", user.id);
  if (error) return false;

  revalidatePath("/account/settings");
  revalidatePath("/dashboard");
  revalidatePath("/admin");
  return true;
}

export async function changeAccountPasswordAction(formData: FormData): Promise<{ ok: boolean }> {
  await requireUser();
  const password = field(formData, "new_password");
  const confirmation = field(formData, "confirm_password");
  if (password.length < 8 || password !== confirmation || password.length > 128) return { ok: false };

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  return { ok: !error };
}
