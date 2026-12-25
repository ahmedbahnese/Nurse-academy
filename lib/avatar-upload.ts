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
  if (file.size > 15 * 1024 * 1024) return "too-large";
  return null;
}

/**
 * Batch 28 (Ahmed): the photo stays compressed on this device — it is
 * NOT stored in the database. Any picked image is downscaled to at
 * most 256px and re-encoded as JPEG until it fits ~120 KB, so a
 * multi-megabyte phone photo is accepted and stored small.
 */
export async function compressAvatarFile(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 256 / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvas-unavailable");
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  for (const quality of [0.85, 0.72, 0.6, 0.48]) {
    const dataUrl = canvas.toDataURL("image/jpeg", quality);
    if (dataUrl.length <= 160_000 || quality === 0.48) return dataUrl;
  }
  return canvas.toDataURL("image/jpeg", 0.48);
}
