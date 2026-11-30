import type { Metadata } from "next";
import { AccountSettings } from "@/components/account-settings";
import { requireUser } from "@/lib/auth";
import { createPrivateMetadata } from "@/lib/seo";

export const metadata: Metadata = createPrivateMetadata({
  title: "إعدادات الحساب",
  description: "إدارة الاسم الظاهر واللغة والمظهر وأمان حساب Nurse Academy.",
  path: "/account/settings"
});
export const dynamic = "force-dynamic";

export default async function AccountSettingsPage() {
  const user = await requireUser();
  return <AccountSettings
    userId={user.id}
    displayName={user.displayName}
    email={user.email}
    locale={user.preferredLanguage}
  />;
}
