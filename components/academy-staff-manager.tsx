"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type FormEvent } from "react";
import {
  assignStaffAction,
  removeStaffMemberAction,
  removeStaffPermissionAction
} from "@/app/dashboard/academy-manager/actions";
import {
  STAFF_PERMISSIONS,
  STAFF_PERMISSION_DESCRIPTIONS,
  STAFF_PERMISSION_LABELS,
  type StaffPermission
} from "@/lib/academy-staff";
import type { AcademyStaffMember } from "@/lib/academy-manager";
import styles from "./academy-staff-manager.module.css";

type Props = {
  academyId: string;
  academyName: string;
  staff: AcademyStaffMember[];
  isEnglish: boolean;
};

type ActionCode =
  | "denied"
  | "invalid"
  | "not-found"
  | "already"
  | "error"
  | "done"
  | "done-membership-warning"
  | "removed"
  | "permission-removed";

const MESSAGES: Record<ActionCode, { ar: string; en: string }> = {
  denied: {
    ar: "غير مصرح لك بإدارة فريق هذه الأكاديمية. لم يُنفذ أي تغيير.",
    en: "You are not authorized to manage this academy's staff. Nothing was changed."
  },
  invalid: {
    ar: "البيانات غير مكتملة أو غير صالحة. تحقق من البريد/المعرّف والصلاحيات المختارة.",
    en: "The data is incomplete or invalid. Check the email/ID and selected permissions."
  },
  "not-found": {
    ar: "لم يُعثر على مستخدم بهذا البريد الإلكتروني أو المعرّف. تأكد من القيمة أو اطلب معرّف المستخدم (UUID) من مسؤول المنصة.",
    en: "No user was found with that email or ID. Check the value, or ask a platform admin for the user's ID (UUID)."
  },
  already: {
    ar: "هذا المستخدم عضو في الأكاديمية بالفعل.",
    en: "This user is already a member of the academy."
  },
  error: {
    ar: "تعذر تنفيذ العملية. أعد المحاولة، وتأكد من أن صلاحية الكتابة مفعّلة لقاعدة البيانات.",
    en: "The operation could not be completed. Try again, and check that the database write permission is enabled."
  },
  done: {
    ar: "تم إسناد الصلاحيات وإضافة المستخدم إلى فريق الأكاديمية.",
    en: "Permissions assigned and the user added to the academy staff."
  },
  "done-membership-warning": {
    ar: "تم إسناد الصلاحيات، لكن لم تُنشأ عضوية الأكاديمية لأن دور العضوية «member» غير مؤكد في قاعدة البيانات بعد — الصلاحيات نفسها فعّالة.",
    en: "Permissions were assigned, but the academy membership row was not created because the 'member' membership role is not confirmed in the database yet — the permissions themselves are active."
  },
  removed: {
    ar: "تمت إزالة العضو من فريق الأكاديمية.",
    en: "The member was removed from the academy staff."
  },
  "permission-removed": {
    ar: "تمت إزالة الصلاحية.",
    en: "The permission was removed."
  }
};

function staffLabel(member: AcademyStaffMember, isEnglish: boolean): string {
  if (member.displayName) return member.displayName;
  if (member.email) return member.email;
  return isEnglish ? `User ${member.userId.slice(0, 8)}…` : `مستخدم ${member.userId.slice(0, 8)}…`;
}

function membershipRoleLabel(role: string | null, isEnglish: boolean): string {
  if (role === "owner") return isEnglish ? "Owner" : "مالك";
  if (role === "manager") return isEnglish ? "Manager" : "مدير";
  if (role === "member") return isEnglish ? "Member" : "عضو";
  if (role) return role;
  return isEnglish ? "No membership row" : "بلا عضوية";
}

/**
 * Per-academy staff management (client). The manager picks a user by email
 * or user UUID and ticks permission checkboxes; every write goes through a
 * server action that re-checks `is_academy_manager` first — a non-manager
 * gets code `denied` back from the server, not just a hidden button.
 * Staff rows are the union of permission holders and membership rows, so
 * owners/managers with no staff permission still appear.
 */
export function AcademyStaffManager({ academyId, academyName, staff, isEnglish }: Props) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [message, setMessage] = useState("");
  const [messageTone, setMessageTone] = useState<"ok" | "error">("ok");
  const [confirmRemoveUserId, setConfirmRemoveUserId] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function showResult(code: string, ok: boolean) {
    const entry = (MESSAGES as Record<string, { ar: string; en: string }>)[code];
    setMessage(entry ? (isEnglish ? entry.en : entry.ar) : isEnglish ? "The operation could not be completed." : "تعذر تنفيذ العملية.");
    setMessageTone(ok ? "ok" : "error");
  }

  function assign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    const formData = new FormData(event.currentTarget);
    startTransition(async () => {
      const result = await assignStaffAction(formData);
      showResult(result.code, result.ok);
      if (result.ok) {
        formRef.current?.reset();
        router.refresh();
      }
    });
  }

  function removePermission(userId: string, permission: StaffPermission) {
    setMessage("");
    const formData = new FormData();
    formData.set("academy_id", academyId);
    formData.set("user_id", userId);
    formData.set("permission", permission);
    startTransition(async () => {
      const result = await removeStaffPermissionAction(formData);
      showResult(result.code, result.ok);
      if (result.ok) router.refresh();
    });
  }

  function removeMember(userId: string) {
    if (confirmRemoveUserId !== userId) {
      setConfirmRemoveUserId(userId);
      return;
    }
    setConfirmRemoveUserId(null);
    setMessage("");
    const formData = new FormData();
    formData.set("academy_id", academyId);
    formData.set("user_id", userId);
    startTransition(async () => {
      const result = await removeStaffMemberAction(formData);
      showResult(result.code, result.ok);
      if (result.ok) router.refresh();
    });
  }

  return (
    <section className={styles.staffSection} aria-labelledby={`staff-${academyId}`}>
      <div className={styles.subHeading}>
        <h3 id={`staff-${academyId}`}>{isEnglish ? "Academy staff" : "فريق الأكاديمية"}</h3>
        <span className={styles.count}>{staff.length}</span>
      </div>
      <p className={styles.staffNote}>
        {isEnglish
          ? "Assign staff by email or user ID. Permissions are enforced on the server — only an academy owner, manager, or platform admin can change them."
          : "أسند الفريق بالبريد الإلكتروني أو معرّف المستخدم. الصلاحيات تُفرض على الخادم — لا يغيّرها إلا مالك الأكاديمية أو مديرها أو مسؤول المنصة."}
      </p>

      <form ref={formRef} onSubmit={assign} className={styles.assignForm}>
        <input type="hidden" name="academy_id" value={academyId} />
        <div className={styles.formField}>
          <label htmlFor={`user-ref-${academyId}`}>
            {isEnglish ? "Staff member email or user ID" : "البريد الإلكتروني أو معرّف المستخدم"}
          </label>
          <input
            id={`user-ref-${academyId}`}
            name="user_ref"
            type="text"
            required
            maxLength={254}
            autoComplete="off"
            placeholder={isEnglish ? "name@example.com or UUID" : "name@example.com أو UUID"}
            disabled={pending}
          />
        </div>
        <fieldset className={styles.permissionFieldset}>
          <legend>{isEnglish ? "Permissions" : "الصلاحيات"}</legend>
          {STAFF_PERMISSIONS.map((permission) => (
            <label key={permission} className={styles.permissionOption}>
              <input type="checkbox" name="permission" value={permission} disabled={pending} />
              <span>
                <strong>{isEnglish ? STAFF_PERMISSION_LABELS[permission].en : STAFF_PERMISSION_LABELS[permission].ar}</strong>
                <small>{isEnglish ? STAFF_PERMISSION_DESCRIPTIONS[permission].en : STAFF_PERMISSION_DESCRIPTIONS[permission].ar}</small>
              </span>
            </label>
          ))}
        </fieldset>
        <button type="submit" className="button button-primary button-small" disabled={pending}>
          {pending ? (isEnglish ? "Saving…" : "جارٍ الحفظ…") : (isEnglish ? "Assign staff" : "إسناد إلى الفريق")}
        </button>
      </form>

      {message && (
        <p className={messageTone === "ok" ? styles.messageOk : styles.messageError} role={messageTone === "ok" ? "status" : "alert"}>
          {message}
        </p>
      )}

      {staff.length === 0 ? (
        <div className="empty-state">
          <h2>{isEnglish ? "No staff yet" : "لا يوجد فريق بعد"}</h2>
          <p>
            {isEnglish
              ? "Nobody has been assigned staff permissions in this academy yet. Owners and managers appear here once they hold a membership or a permission."
              : "لم تُسند صلاحيات فريق لأحد في هذه الأكاديمية بعد. يظهر المالك والمدير هنا عندما يحمل عضوية أو صلاحية."}
          </p>
        </div>
      ) : (
        <ul className={styles.staffList}>
          {staff.map((member) => (
            <li key={member.userId} className={styles.staffRow}>
              <div className={styles.staffIdentity}>
                <strong>{staffLabel(member, isEnglish)}</strong>
                {member.email && member.displayName && <span dir="ltr">{member.email}</span>}
                {!member.displayName && !member.email && (
                  <span className={styles.profileNote}>
                    {isEnglish
                      ? "Name unavailable under current read permissions — shown by user ID only."
                      : "الاسم غير متاح وفق صلاحيات القراءة الحالية — يظهر معرّف المستخدم فقط."}
                  </span>
                )}
                <span className={styles.roleBadge}>{membershipRoleLabel(member.membershipRole, isEnglish)}</span>
              </div>
              <div className={styles.permissionChips}>
                {member.permissions.length === 0 ? (
                  <span className={styles.noPermissions}>{isEnglish ? "No staff permissions" : "بلا صلاحيات فريق"}</span>
                ) : (
                  member.permissions.map((permission) => (
                    <span key={permission} className={styles.permissionChip}>
                      {isEnglish ? STAFF_PERMISSION_LABELS[permission].en : STAFF_PERMISSION_LABELS[permission].ar}
                      <button
                        type="button"
                        onClick={() => removePermission(member.userId, permission)}
                        disabled={pending}
                        aria-label={`${isEnglish ? "Remove" : "إزالة"} ${isEnglish ? STAFF_PERMISSION_LABELS[permission].en : STAFF_PERMISSION_LABELS[permission].ar}`}
                      >
                        ✕
                      </button>
                    </span>
                  ))
                )}
              </div>
              <button
                type="button"
                className={`button button-small ${confirmRemoveUserId === member.userId ? "button-danger" : "button-secondary"}`}
                onClick={() => removeMember(member.userId)}
                disabled={pending}
              >
                {confirmRemoveUserId === member.userId
                  ? (isEnglish ? "Confirm removal?" : "تأكيد الإزالة؟")
                  : (isEnglish ? "Remove member" : "إزالة العضو")}
              </button>
              {confirmRemoveUserId === member.userId && (
                <span className={styles.removeNote}>
                  {isEnglish
                    ? "Removes all staff permissions. An owner/manager membership is kept and never demoted by this action."
                    : "يزيل كل صلاحيات الفريق. عضوية المالك/المدير تُحفظ ولا تُسحب بهذا الإجراء."}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className={styles.staffFootnote}>
        {isEnglish
          ? `Staff of ${academyName}. Removing a member never demotes an owner or manager.`
          : `فريق ${academyName}. إزالة العضو لا تسحب عضوية المالك أو المدير أبدًا.`}
      </p>
    </section>
  );
}
