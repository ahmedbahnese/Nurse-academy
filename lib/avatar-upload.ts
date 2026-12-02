/**
 * Local-only avatar upload rules (Batch 14). The photo is stored in this
 * browser only (localStorage, never uploaded to Supabase) — the same rule
 * the account settings page already used; extracted here so the avatar
 * menu and the settings form share one validator.
 */
export const AVATAR_ALLOWED_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
export const AVATAR_MAX_BYTES = 250 * 1024;

export type AvatarFileError = "unsupported-type" | "too-large";

/** Pure check: null when the file may be used as a profile photo. */
export function validateAvatarFile(file: { type: string; size: number }): AvatarFileError | null {
  if (!AVATAR_ALLOWED_TYPES.includes(file.type as (typeof AVATAR_ALLOWED_TYPES)[number])) {
    return "unsupported-type";
  }
  if (file.size > AVATAR_MAX_BYTES) return "too-large";
  return null;
}
