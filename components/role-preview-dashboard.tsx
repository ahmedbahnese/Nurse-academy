"use client";

import { useSyncExternalStore } from "react";
import { exitRolePreviewAction } from "@/app/admin/preview/actions";
import { previewRoleLabel, readPreviewRoleFromCookieString, type PreviewRole } from "@/lib/role-preview";

/**
 * Role-preview banner (Batch 11, rewritten client-side in Batch 12).
 *
 * The banner used to be a server component that read the httpOnly
 * preview cookie in the root layout — but a dynamic read in the shared
 * layout flipped the WHOLE app dynamic (every route ƒ, catalog ISR
 * lost; verified by a build with the banner removed: /catalog back to
 * ○). It is now a client component: it reads the display-only
 * `na_view_as_label` cookie (same role, same expiry, set together
 * with the httpOnly enforcement cookie) via useSyncExternalStore, so
 * the layout stays fully static and there is no hydration mismatch
 * (server snapshot is null, client snapshot reads the cookie).
 * Enforcement never touches this cookie — the server still reads
 * `na_view_as` (httpOnly) in getCurrentUser().
 *
 * The strip appears a beat after first paint (hydration) and stays
 * put across client-side navigation; the cookie only changes via a
 * full redirect (entering/exiting a preview), so no live subscription
 * is needed. When there is no label cookie it renders nothing. The
 * label is shown bilingually (the site is Arabic-first); the scope
 * note for academy-manager is the same plain wording the server
 * banner used to show.
 */
function subscribeToPreviewCookie(): () => void {
  // The label cookie changes only on a full redirect (preview entry
  // sets it, the exit action deletes it), never during a session.
  return () => {};
}

function getPreviewRoleSnapshot(): PreviewRole | null {
  return readPreviewRoleFromCookieString(document.cookie);
}

function getPreviewRoleServerSnapshot(): PreviewRole | null {
  return null;
}

export function RolePreviewBanner() {
  const role = useSyncExternalStore(subscribeToPreviewCookie, getPreviewRoleSnapshot, getPreviewRoleServerSnapshot);

  if (!role) return null;
  const labelAr = previewRoleLabel(role, "ar");
  const labelEn = previewRoleLabel(role, "en");
  const scopeNote =
    role === "academy-manager" ? " — النطاق: الأكاديميات التي تديرها فقط، بلا صلاحيات مدير المنصة / Scope: only academies you manage, no platform-admin powers" : "";
  return (
    <div className="role-preview-banner" role="status">
      <span>
        <strong>{`تعاين المنصة بدور: ${labelAr} / Viewing as: ${labelEn}`}</strong>
        {scopeNote}
      </span>
      <span>اللوحة والبيانات حقيقية — حسابك لم يتغير ولا ننتحل أي مستخدم آخر. / Real dashboard, real data — your account is unchanged and no other user is impersonated.</span>
      <form action={exitRolePreviewAction}>
        <button className="button button-small" type="submit">
          إنهاء المعاينة / Exit preview
        </button>
      </form>
    </div>
  );
}
