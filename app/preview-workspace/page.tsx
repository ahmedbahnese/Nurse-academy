import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { createSeoMetadata } from "@/lib/seo";

export const metadata: Metadata = createSeoMetadata({
  title: "مساحة العمل",
  description: "مساحة عملك في Nurse Academy — دوراتك وتقدمك وشهاداتك.",
  path: "/preview-workspace",
  index: false,
  follow: false,
  canonical: false,
  includeSocial: false
});

/**
 * D7 fix: this route used to render nothing but a 404. It now sends the
 * visitor to the real workspace — the student dashboard — instead of a
 * dead end. The path is kept (rather than deleted) so old links land
 * somewhere useful.
 */
export default function PreviewWorkspacePage() {
  redirect("/dashboard");
}
