import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth-form";
import { getCurrentUser } from "@/lib/auth";
import { createPrivateMetadata } from "@/lib/seo";

export const metadata: Metadata = createPrivateMetadata({
  title: "تسجيل الدخول إلى حساب الطالب",
  description: "سجل الدخول إلى حسابك في Nurse Academy للوصول إلى المساحة المخصصة لدورك. هذه الصفحة مخصصة للحسابات وليست صفحة محتوى عامة.",
  path: "/login"
});

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; status?: string; next?: string; switch?: string }> }) {
  const user = await getCurrentUser();
  if (user) redirect("/dashboard");
  const params = await searchParams;
  // Batch 13: ?switch=1 comes from the avatar menu's "switch account" —
  // the OAuth buttons force the provider's account chooser.
  return <AuthForm mode="login" result={params.error || params.status} next={params.next} forceAccountChooser={params.switch === "1"} />;
}
