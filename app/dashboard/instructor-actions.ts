"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

function text(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

export async function saveInstructorProfileAction(formData: FormData): Promise<{ ok: boolean; message?: string }> {
  const user = await requireRole("teacher");
  const displayName = text(formData, "display_name").slice(0, 80);
  const preferredLanguage = text(formData, "preferred_language");

  if (!displayName || (preferredLanguage !== "ar" && preferredLanguage !== "en")) {
    return { ok: false, message: "Enter a name and choose a supported language." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ display_name: displayName, preferred_language: preferredLanguage })
    .eq("id", user.id);

  if (error) return { ok: false, message: "The profile could not be saved. Please try again." };
  revalidatePath("/dashboard");
  return { ok: true };
}

export async function updateInstructorLanguageAction(language: "ar" | "en"): Promise<boolean> {
  const user = await requireRole("teacher");
  if (language !== "ar" && language !== "en") return false;

  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ preferred_language: language }).eq("id", user.id);
  if (error) return false;
  revalidatePath("/dashboard");
  return true;
}
