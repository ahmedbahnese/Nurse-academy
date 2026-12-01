import { cookies } from "next/headers";
import { exitRolePreviewAction } from "@/app/admin/preview/actions";
import { getCurrentUser } from "@/lib/auth";
import { parsePreviewRole, previewRoleLabel, PREVIEW_COOKIE } from "@/lib/role-preview";

/**
 * Role-preview banner (Batch 11) — repurposed file: this used to render
 * the mock role dashboard (hardcoded module names, no data). The mock
 * is gone: /admin/preview/[role] now opens the role's REAL dashboard,
 * and this component is the strip that stays visible on every page
 * while a preview is active, naming the role and offering the exit.
 *
 * Rendered in the root layout behind Suspense. It reads the preview
 * cookie first and returns null immediately when there is none, so
 * ordinary visits pay no database query for it.
 */
export async function RolePreviewBanner() {
  let role = null;
  try {
    role = parsePreviewRole((await cookies()).get(PREVIEW_COOKIE)?.value);
  } catch {
    return null;
  }
  if (!role) return null;
  const user = await getCurrentUser();
  if (!user || !user.isPreviewing || user.previewRole !== role) return null;
  const ar = user.preferredLanguage !== "en";
  const label = previewRoleLabel(role, ar ? "ar" : "en");
  const scopeNote =
    role === "academy-manager"
      ? ar
        ? "النطاق: كل الأكاديميات (حسابك مدير)"
        : "Scope: all academies (your account is an administrator)"
      : null;
  return (
    <div className="role-preview-banner" role="status">
      <span>
        <strong>{ar ? `تعاين المنصة بدور: ${label}` : `Viewing the platform as: ${label}`}</strong>
        {scopeNote ? ` — ${scopeNote}` : ""}
      </span>
      <span>{ar ? "اللوحة والبيانات حقيقية — حسابك لم يتغير ولا ننتحل أي مستخدم آخر." : "Real dashboard, real data — your account is unchanged and no other user is impersonated."}</span>
      <form action={exitRolePreviewAction}>
        <button className="button button-small" type="submit">
          {ar ? "إنهاء المعاينة" : "Exit preview"}
        </button>
      </form>
    </div>
  );
}
