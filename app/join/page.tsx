import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createSeoMetadata } from "@/lib/seo";

export const metadata: Metadata = createSeoMetadata({
  title: "إنشاء حساب طالب",
  description: "التسجيل المتاح حاليًا في Nurse Academy هو حساب الطالب.",
  path: "/join",
  keywords: ["حساب طالب", "Nurse Academy"],
  index: false,
  follow: true
});

export default function JoinPage() {
  redirect("/signup");
}
