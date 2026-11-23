import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth-form";
import { getCurrentUser } from "@/lib/auth";
import { createSeoMetadata } from "@/lib/seo";

export const metadata: Metadata = createSeoMetadata({
  title: "إنشاء حساب طالب للتمريض",
  description: "أنشئ حساب طالب في Nurse Academy للوصول إلى الخدمات التعليمية المتاحة. التسجيل لا يضيف مدفوعات أو اشتراكات إلى المنصة.",
  path: "/signup",
  index: false,
  follow: true
});

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ error?: string; status?: string }> }) {
  const user = await getCurrentUser();
  if (user) redirect("/dashboard");
  const params = await searchParams;
  return <AuthForm mode="signup" result={params.error || params.status} />;
}
