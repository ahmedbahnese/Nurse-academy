/**
 * Batch 27 — Sahty-shaped account settings tabs.
 * Hash aliases mirror Sahty (#profile→personal, #password→security,
 * #settings→preferences) so old links keep working. There is no delete
 * tab: Nurse Academy has no account-deletion backend, so none is faked.
 */
export type SettingsTab = "personal" | "security" | "preferences";

export function settingsTabFromHash(hash: string): SettingsTab {
  switch (hash.replace(/^#/, "").toLowerCase()) {
    case "security":
    case "password":
      return "security";
    case "preferences":
    case "settings":
    case "appearance":
      return "preferences";
    default:
      return "personal";
  }
}
