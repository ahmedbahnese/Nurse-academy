// Removed Batch 25 (Ahmed 2026-12-24): «بضغط على الرئيسية بيرجعني
// للوحتي». Home must stay home for signed-in users too; the dashboard
// is reached via «لوحتي». Kept as a no-op because snapshot pushes
// cannot delete files; nothing imports this anymore.
export function HomeAuthRedirect() {
  return null;
}
