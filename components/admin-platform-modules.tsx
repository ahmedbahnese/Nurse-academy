"use client";

import { useRef, useState } from "react";
import { togglePlatformModuleAction } from "@/app/admin/actions";
import { ConfirmDialog } from "@/components/admin-confirm-dialog";
import styles from "@/components/admin-platform.module.css";

export type PlatformModuleRow = {
  key: string;
  label: string;
  /** null = no config row exists yet (migration not applied or key unseeded); the documented default is enabled. */
  enabled: boolean | null;
  configured: boolean;
};

/**
 * Module on/off toggles. Each toggle opens a ConfirmDialog stating
 * exactly which module is being switched and to what state; the server
 * action runs only on explicit confirm. Toggling stores the config in
 * public.platform_modules — it does not hide the module from any UI
 * yet (no module page reads the table today); that enforcement is a
 * separate follow-up, stated on the page itself.
 */
export function AdminPlatformModules({ modules }: { modules: PlatformModuleRow[] }) {
  const [pending, setPending] = useState<PlatformModuleRow | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);
  // Set only by the dialog's confirm button: the resubmission that
  // follows must be allowed through the onSubmit guard below.
  const confirmedRef = useRef(false);

  function requestToggle(module: PlatformModuleRow) {
    setPending(module);
  }

  return (
    <div className={styles.list}>
      {modules.map((module) => {
        const enabled = module.enabled ?? true;
        return (
          <div className={styles.row} key={module.key}>
            <div className={styles.rowMain}>
              <strong>
                {module.label}{" "}
                {!module.configured && <span className={styles.defaultTag}>افتراضي: مفعّل</span>}
              </strong>
              <small>{enabled ? "الوحدة مفعّلة في إعدادات المنصة." : "الوحدة موقوفة في إعدادات المنصة."}</small>
            </div>
            <form
              ref={pending?.key === module.key ? formRef : undefined}
              action={togglePlatformModuleAction}
              onSubmit={(event) => {
                // Never toggle without an explicit confirmation.
                if (confirmedRef.current) {
                  confirmedRef.current = false;
                  return;
                }
                event.preventDefault();
                requestToggle(module);
              }}
            >
              <input type="hidden" name="module_key" value={module.key} />
              <input type="hidden" name="enabled" value={enabled ? "false" : "true"} />
              <button
                type="submit"
                className={`${styles.toggle} ${enabled ? styles.toggleOn : styles.toggleOff}`}
                aria-pressed={enabled}
              >
                {enabled ? "مفعّلة ✓" : "موقوفة"}
              </button>
            </form>
          </div>
        );
      })}
      {pending && (
        <ConfirmDialog
          title={(pending.enabled ?? true) ? `إيقاف وحدة ${pending.label}؟` : `تفعيل وحدة ${pending.label}؟`}
          description={
            (pending.enabled ?? true)
              ? `سيتم ضبط الوحدة «${pending.label}» على «موقوفة» في إعدادات المنصة. يُحفظ هذا الإعداد في قاعدة البيانات، ولا يخفي الوحدة من الواجهة بعد — قراءة الإعداد من صفحات الوحدات خطوة لاحقة.`
              : `سيتم ضبط الوحدة «${pending.label}» على «مفعّلة» في إعدادات المنصة.`
          }
          confirmLabel={(pending.enabled ?? true) ? "تأكيد الإيقاف" : "تأكيد التفعيل"}
          cancelLabel="إلغاء"
          danger={pending.enabled ?? true}
          onCancel={() => setPending(null)}
          onConfirm={() => {
            const form = formRef.current;
            setPending(null);
            // Allow this one resubmission through the onSubmit guard.
            confirmedRef.current = true;
            form?.requestSubmit();
          }}
        />
      )}
    </div>
  );
}
