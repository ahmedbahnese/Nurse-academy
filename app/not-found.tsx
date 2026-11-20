import type { Metadata } from "next";
import { NotFoundMessage } from "@/components/not-found-message";

export const metadata: Metadata = {
  title: "الصفحة غير موجودة | Page not found",
  robots: { index: false, follow: false }
};

export default function NotFound() {
  return <NotFoundMessage />;
}
