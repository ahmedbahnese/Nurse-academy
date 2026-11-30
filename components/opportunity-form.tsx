"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { FloatingWindow, FloatingWindowActions } from "@/components/floating-window";
import { useLanguage } from "@/components/language-provider";
import {
  createOpportunityAction,
  deleteOpportunityAction,
  publishOpportunityAction,
  unpublishOpportunityAction,
  updateOpportunityAction,
  type OpportunityStatus,
  type OpportunityType
} from "@/app/admin/opportunities/actions";
import styles from "./opportunity-form.module.css";

export type Opportunity = {
  id: string;
  title_ar: string;
  title_en: string;
  description_ar: string;
  description_en: string;
  opportunity_type: OpportunityType;
  country: string;
  specialty: string;
  deadline_at: string | null;
  source_url: string;
  source_name: string;
  verified_at: string | null;
  status: OpportunityStatus;
  created_at: string;
  updated_at: string;
};

const TYPES: OpportunityType[] = [
  "scholarship",
  "external_course",
  "training",
  "conference",
  "professional_development",
  "job"
];

const STATUSES: OpportunityStatus[] = ["draft", "published", "expired", "archived"];

/** Formats a stored ISO timestamp as a local `datetime-local` input value. */
function toDateTimeLocal(iso: string | null) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Formats a stored ISO timestamp as a local `date` input value. */
function toDateInput(iso: string | null) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function OpportunityForm({
  opportunity,
  preferredLanguage
}: {
  opportunity?: Opportunity;
  preferredLanguage: "ar" | "en";
}) {
  const { locale, setLocale } = useLanguage();
  const [confirmDelete, setConfirmDelete] = useState(false);
  useEffect(() => setLocale(preferredLanguage), [preferredLanguage, setLocale]);
  const ar = locale === "ar";
  const editing = Boolean(opportunity);
  const copy = ar
    ? {
        titleAr: "العنوان بالعربية",
        titleEn: "العنوان بالإنجليزية",
        descAr: "الوصف بالعربية",
        descEn: "الوصف بالإنجليزية",
        type: "نوع الفرصة",
        country: "الدولة",
        specialty: "التخصص",
        deadline: "الموعد النهائي للتقديم",
        sourceUrl: "رابط المصدر الرسمي",
        sourceUrlHint: "يجب أن يبدأ بـ https:// — لا تُنشر الفرصة بدونه.",
        sourceName: "اسم المصدر",
        verifiedAt: "تاريخ التحقق",
        verifiedHint: "لا تُنشر الفرصة قبل إدخال تاريخ التحقق.",
        status: "الحالة",
        create: "إنشاء الفرصة",
        save: "حفظ التغييرات",
        publish: "نشر",
        unpublish: "إلغاء النشر",
        viewPublic: "عرض في صفحة الفرص",
        delete: "حذف الفرصة",
        deleteTitle: "حذف هذه الفرصة؟",
        deleteBody: "سيُحذف هذا السجل نهائيًا ولا يمكن استعادته.",
        deleteConfirm: "نعم، احذفها",
        cancel: "إلغاء",
        required: "مطلوب",
        noDeadline: "بلا موعد نهائي"
      }
    : {
        titleAr: "Arabic title",
        titleEn: "English title",
        descAr: "Arabic description",
        descEn: "English description",
        type: "Opportunity type",
        country: "Country",
        specialty: "Specialty",
        deadline: "Application deadline",
        sourceUrl: "Official source URL",
        sourceUrlHint: "Must start with https:// — required before publishing.",
        sourceName: "Source name",
        verifiedAt: "Verification date",
        verifiedHint: "A verification date is required before publishing.",
        status: "Status",
        create: "Create opportunity",
        save: "Save changes",
        publish: "Publish",
        unpublish: "Unpublish",
        viewPublic: "View on opportunities page",
        delete: "Delete opportunity",
        deleteTitle: "Delete this opportunity?",
        deleteBody: "This record will be permanently deleted and cannot be restored.",
        deleteConfirm: "Yes, delete it",
        cancel: "Cancel",
        required: "Required",
        noDeadline: "No deadline"
      };
  const typeLabel = (value: OpportunityType) =>
    ar
      ? ({ scholarship: "منحة", external_course: "دورة خارجية", training: "تدريب", conference: "مؤتمر", professional_development: "تطوير مهني", job: "وظيفة" }[value] ?? value)
      : value;
  const statusLabel = (value: OpportunityStatus) =>
    ar ? ({ draft: "مسودة", published: "منشورة", expired: "منتهية", archived: "مؤرشفة" }[value] ?? value) : value;

  return (
    <article className={`detail-card ${styles.card}`}>
      {editing && opportunity ? (
        <div className={styles.heading}>
          <h3>{opportunity.title_ar || opportunity.title_en}</h3>
          <span className={`status-pill ${opportunity.status === "expired" ? styles.statusExpired : `status-${opportunity.status}`}`}>
            {statusLabel(opportunity.status)}
          </span>
        </div>
      ) : (
        <h3>{ar ? "إضافة فرصة جديدة" : "Add a new opportunity"}</h3>
      )}
      <form action={editing ? updateOpportunityAction : createOpportunityAction} className={styles.form}>
        {editing && opportunity ? <input type="hidden" name="opportunity_id" value={opportunity.id} /> : null}
        <div className="form-grid">
          <div className="form-field">
            <label htmlFor={`${editing ? `title-ar-${opportunity?.id}` : "new-title-ar"}`}>{copy.titleAr} — {copy.required}</label>
            <input id={editing ? `title-ar-${opportunity?.id}` : "new-title-ar"} name="title_ar" defaultValue={opportunity?.title_ar ?? ""} required maxLength={160} />
          </div>
          <div className="form-field">
            <label htmlFor={`${editing ? `title-en-${opportunity?.id}` : "new-title-en"}`}>{copy.titleEn} — {copy.required}</label>
            <input id={editing ? `title-en-${opportunity?.id}` : "new-title-en"} name="title_en" defaultValue={opportunity?.title_en ?? ""} required maxLength={160} />
          </div>
          <div className="form-field">
            <label htmlFor={`${editing ? `desc-ar-${opportunity?.id}` : "new-desc-ar"}`}>{copy.descAr}</label>
            <textarea id={editing ? `desc-ar-${opportunity?.id}` : "new-desc-ar"} name="description_ar" defaultValue={opportunity?.description_ar ?? ""} maxLength={5000} />
          </div>
          <div className="form-field">
            <label htmlFor={`${editing ? `desc-en-${opportunity?.id}` : "new-desc-en"}`}>{copy.descEn}</label>
            <textarea id={editing ? `desc-en-${opportunity?.id}` : "new-desc-en"} name="description_en" defaultValue={opportunity?.description_en ?? ""} maxLength={5000} />
          </div>
          <div className="form-field">
            <label htmlFor={`${editing ? `type-${opportunity?.id}` : "new-type"}`}>{copy.type} — {copy.required}</label>
            <select id={editing ? `type-${opportunity?.id}` : "new-type"} name="opportunity_type" defaultValue={opportunity?.opportunity_type ?? "scholarship"}>
              {TYPES.map((value) => <option key={value} value={value}>{typeLabel(value)}</option>)}
            </select>
          </div>
          <div className="form-field">
            <label htmlFor={`${editing ? `country-${opportunity?.id}` : "new-country"}`}>{copy.country}</label>
            <input id={editing ? `country-${opportunity?.id}` : "new-country"} name="country" defaultValue={opportunity?.country ?? ""} maxLength={100} />
          </div>
          <div className="form-field">
            <label htmlFor={`${editing ? `specialty-${opportunity?.id}` : "new-specialty"}`}>{copy.specialty}</label>
            <input id={editing ? `specialty-${opportunity?.id}` : "new-specialty"} name="specialty" defaultValue={opportunity?.specialty ?? ""} maxLength={100} />
          </div>
          <div className="form-field">
            <label htmlFor={`${editing ? `deadline-${opportunity?.id}` : "new-deadline"}`}>{copy.deadline}</label>
            <input id={editing ? `deadline-${opportunity?.id}` : "new-deadline"} name="deadline_at" type="datetime-local" defaultValue={toDateTimeLocal(opportunity?.deadline_at ?? null)} />
          </div>
          <div className="form-field">
            <label htmlFor={`${editing ? `source-url-${opportunity?.id}` : "new-source-url"}`}>{copy.sourceUrl} — {copy.required}</label>
            <input id={editing ? `source-url-${opportunity?.id}` : "new-source-url"} name="source_url" type="url" dir="ltr" defaultValue={opportunity?.source_url ?? ""} required pattern="https://.*" maxLength={500} />
            <small>{copy.sourceUrlHint}</small>
          </div>
          <div className="form-field">
            <label htmlFor={`${editing ? `source-name-${opportunity?.id}` : "new-source-name"}`}>{copy.sourceName}</label>
            <input id={editing ? `source-name-${opportunity?.id}` : "new-source-name"} name="source_name" defaultValue={opportunity?.source_name ?? ""} maxLength={100} />
          </div>
          <div className="form-field">
            <label htmlFor={`${editing ? `verified-${opportunity?.id}` : "new-verified"}`}>{copy.verifiedAt}</label>
            <input id={editing ? `verified-${opportunity?.id}` : "new-verified"} name="verified_at" type="date" defaultValue={toDateInput(opportunity?.verified_at ?? null)} />
            <small>{copy.verifiedHint}</small>
          </div>
          <div className="form-field">
            <label htmlFor={`${editing ? `status-${opportunity?.id}` : "new-status"}`}>{copy.status}</label>
            <select id={editing ? `status-${opportunity?.id}` : "new-status"} name="status" defaultValue={opportunity?.status ?? "draft"}>
              {STATUSES.map((value) => <option key={value} value={value}>{statusLabel(value)}</option>)}
            </select>
          </div>
        </div>
        <div className="admin-form-actions">
          <button className="button button-primary" type="submit">{editing ? copy.save : copy.create}</button>
          {editing && opportunity?.status === "published" ? <Link className="text-link" href="/opportunities">{copy.viewPublic}</Link> : null}
        </div>
      </form>
      {editing && opportunity ? (
        <div className={styles.rowActions}>
          {opportunity.status === "published" ? (
            <form action={unpublishOpportunityAction}>
              <input type="hidden" name="opportunity_id" value={opportunity.id} />
              <button className="button button-secondary button-small" type="submit">{copy.unpublish}</button>
            </form>
          ) : (
            <form action={publishOpportunityAction}>
              <input type="hidden" name="opportunity_id" value={opportunity.id} />
              <button className="button button-secondary button-small" type="submit">{copy.publish}</button>
            </form>
          )}
          <button className="button button-danger button-small" type="button" onClick={() => setConfirmDelete(true)}>{copy.delete}</button>
        </div>
      ) : null}
      {confirmDelete && opportunity ? (
        <FloatingWindow dir={ar ? "rtl" : "ltr"} title={copy.deleteTitle} onClose={() => setConfirmDelete(false)} closeLabel={copy.cancel} width={480}>
          <p>{copy.deleteBody}</p>
          <p><strong>{opportunity.title_ar || opportunity.title_en}</strong></p>
          <FloatingWindowActions>
            <form action={deleteOpportunityAction}>
              <input type="hidden" name="opportunity_id" value={opportunity.id} />
              <button className="button button-danger" type="submit">{copy.deleteConfirm}</button>
            </form>
            <button className="button button-secondary" type="button" onClick={() => setConfirmDelete(false)}>{copy.cancel}</button>
          </FloatingWindowActions>
        </FloatingWindow>
      ) : null}
    </article>
  );
}
