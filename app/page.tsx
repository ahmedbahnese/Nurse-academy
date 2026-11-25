import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.roles.includes("admin")) redirect("/admin");
  if (user.roles.includes("teacher") || user.roles.includes("student")) redirect("/dashboard");
  redirect("/login?error=unauthorized");
}
