import type { Metadata } from "next";
import Link from "next/link";
import { createSeoMetadata } from "@/lib/seo";
import { MODULE_LABELS, isKnownModuleKey } from "@/lib/platform-modules-keys";
import styles from "./module-disabled.module.css";

export const metadata: Metadata = createSeoMetadata({
  title: "الوحدة موقوفة مؤقتًا",
  description: "هذه الوحدة في Nurse Academy موقوفة مؤقتًا من قبل إدارة المنصة.",
  path: "/module-disabled",
  index: false,
  follow: false,
  canonical: false,
  includeSocial: false
});

/**
 * Honest "module disabled by the administrator" state. This page does
 * NO data fetching (no Supabase call), so it can never 500 because of a
 * missing table or a failed query. An unknown or missing `module` param
 * still renders the generic message — never an error.
 */
export default async function ModuleDisabledPage({
  searchParams
}: {
  searchParams: Promise<{ module?: string }>;
}) {
  const { module } = await searchParams;
  const knownKey = module && isKnownModuleKey(module) ? module : null;
  const label = knownKey ? MODULE_LABELS[knownKey] : null;

  return (
    <main className="section">
      <div className="container">
        <div className="empty-state">
          <h1>هذه الوحدة موقوفة حاليًا</h1>
          <p>
            {label
              ? `أوقفت إدارة المنصة وحدة «${label.ar}» مؤقتًا، لذلك لا يمكن الوصول إلى صفحاتها الآن.`
              : "أوقفت إدارة المنصة هذه الوحدة مؤقتًا، لذلك لا يمكن الوصول إلى صفحاتها الآن."}
          </p>
          <p lang="en">
            {label
              ? `The administrator has temporarily disabled the “${label.en}” module, so its pages are unavailable right now.`
              : "The administrator has temporarily disabled this module, so its pages are unavailable right now."}
          </p>
          <p>إذا كنت تعتقد أن هذا خطأ، تواصل مع إدارة المنصة. / If you think this is a mistake, please contact the platform administrators.</p>
          <div className={styles.actions}>
            <Link className="button button-primary" href="/">
              العودة إلى الرئيسية / Home
            </Link>
            <Link className="button button-secondary" href="/dashboard">
              لوحة التحكم / Dashboard
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
