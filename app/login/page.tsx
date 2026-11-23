import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth-form";
import { getCurrentUser } from "@/lib/auth";
import { createSeoMetadata } from "@/lib/seo";

export const metadata: Metadata = createSeoMetadata({
  title: "تسجيل الدخول إلى حساب الطالب",
  description: "سجل الدخول إلى حسابك في Nurse Academy للوصول إلى المساحة المخصصة لدورك. هذه الصفحة مخصصة للحسابات وليست صفحة محتوى عامة.",
  path: "/login",
  index: false,
  follow: true
});

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; next?: string }> }) {
  const user = await getCurrentUser();
  if (user) redirect("/dashboard");
  const params = await searchParams;
  return <AuthForm mode="login" result={params.error} next={params.next} />;
}
