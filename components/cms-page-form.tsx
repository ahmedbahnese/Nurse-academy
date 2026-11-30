"use client";

import Link from "next/link";
import CmsEditor from "@/components/cms-editor";
import type { CmsPage, CmsPageStatus } from "@/lib/supabase/types";
import styles from "./cms-page-form.module.css";

type Props = {
  mode: "create" | "edit";
  page?: CmsPage;
  action: (formData: FormData) => void;
};

const STATUSES: CmsPageStatus[] = ["draft", "published", "archived"];

const statusLabel: Record<CmsPageStatus, { ar: string; en: string }> = {
  draft: { ar: "مسودة", en: "Draft" },
  published: { ar: "منشورة", en: "Published" },
  archived: { ar: "مؤرشفة", en: "Archived" }
};

/**
 * Create/edit form for one CMS page. Renders the slug, both titles, the
 * status, and the bilingual Tiptap body editor. The body HTML is sanitized
 * server-side on save; nothing here trusts client input.
 */
export default function CmsPageForm({ mode, page, action }: Props) {
  return (
    <form action={action} className={styles.form}>
      {page && <input type="hidden" name="page_id" value={page.id} />}
      <div className={styles.grid}>
        <div className="form-field">
          <label htmlFor="cms-slug">الرابط المختصر (slug) / Slug</label>
          <input
            id="cms-slug"
            name="slug"
            defaultValue={page?.slug ?? ""}
            required
            maxLength={160}
            pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
            title="أحرف إنجليزية صغيرة وأرقام وشرطات فقط، مثال: about-us"
            dir="ltr"
            placeholder="about-us"
          />
          <small>يظهر في الرابط العام ‎/cms/&lt;slug&gt;‎ — أحرف إنجليزية صغيرة وأرقام وشرطات فقط، ويجب أن يكون فريدًا.</small>
        </div>
        <div className="form-field">
          <label htmlFor="cms-status">الحالة / Status</label>
          <select id="cms-status" name="status" defaultValue={page?.status ?? "draft"}>
            {STATUSES.map((value) => (
              <option key={value} value={value}>
                {statusLabel[value].ar} — {statusLabel[value].en}
              </option>
            ))}
          </select>
          <small>النشر من هنا يجعل الصفحة عامة فورًا على ‎/cms/&lt;slug&gt;‎.</small>
        </div>
        <div className="form-field">
          <label htmlFor="cms-title-ar">العنوان بالعربية *</label>
          <input id="cms-title-ar" name="title_ar" defaultValue={page?.title_ar ?? ""} required maxLength={160} />
        </div>
        <div className="form-field">
          <label htmlFor="cms-title-en">العنوان بالإنجليزية * / Title (English)</label>
          <input id="cms-title-en" name="title_en" defaultValue={page?.title_en ?? ""} required maxLength={160} dir="ltr" />
        </div>
      </div>
      <div className={styles.editorBlock}>
        <span className={styles.editorLabel}>محتوى الصفحة — العربية / الإنجليزية (بدّل اللغة من شريط الأدوات)</span>
        <CmsEditor initialArabic={page?.body_ar ?? ""} initialEnglish={page?.body_en ?? ""} />
        <small>يُحفظ المحتوى بعد تعقيمه من أي أكواد ضارة؛ الروابط والصور والجداول مسموحة.</small>
      </div>
      <div className={styles.actions}>
        <button className="button button-primary" type="submit">
          {mode === "create" ? "إنشاء الصفحة" : "حفظ التغييرات"}
        </button>
        <Link className="button button-secondary" href="/admin/cms">
          العودة إلى قائمة الصفحات
        </Link>
      </div>
    </form>
  );
}
