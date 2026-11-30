"use client";

import { useState } from "react";
import { FloatingWindow, FloatingWindowActions } from "@/components/floating-window";
import { deleteMediaAction, uploadMediaAction } from "@/app/admin/media/actions";
import type { MediaAsset } from "@/lib/supabase/types";
import styles from "./media-manager.module.css";

type Props = { assets: MediaAsset[]; status?: string; ar: boolean };

const noticeCopy: Record<string, { ar: string; en: string }> = {
  "media-saved": { ar: "تم رفع الملف وحفظه.", en: "File uploaded and saved." },
  "media-deleted": { ar: "تم حذف الملف.", en: "File deleted." },
  "file-invalid": { ar: "الملف غير صالح — اختر ملفًا حجمه بين 1 بايت و50 ميغابايت.", en: "Invalid file — choose a file between 1 byte and 50 MB." },
  "file-type-invalid": { ar: "نوع الملف غير مسموح — المسموح: PDF وJPG وPNG وWebP وMP3 وWAV وMP4 وWebM فقط.", en: "File type not allowed — PDF, JPG, PNG, WebP, MP3, WAV, MP4 and WebM only." },
  "media-upload-error": { ar: "تعذر رفع الملف إلى التخزين. قد تكون سياسة التخزين للوسائط غير مطبقة بعد — راجع مسؤول المنصة.", en: "The file could not be uploaded to storage. The media storage policy may not be applied yet." },
  "media-save-error": { ar: "تم رفع الملف لكن تعذر حفظ سجله. أعد المحاولة.", en: "The file uploaded but its record could not be saved. Try again." },
  "media-delete-error": { ar: "تعذر حذف الملف. أعد المحاولة.", en: "The file could not be deleted. Try again." },
  "media-not-found": { ar: "الملف غير موجود.", en: "File not found." },
  "invalid-media": { ar: "بيانات الملف غير صالحة.", en: "Invalid file data." }
};

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(value: string) {
  return new Date(value).toLocaleDateString("ar-EG", { year: "numeric", month: "short", day: "numeric" });
}

export default function MediaManager({ assets, status = "", ar }: Props) {
  const [confirmAsset, setConfirmAsset] = useState<MediaAsset | null>(null);
  const notice = status ? noticeCopy[status] : null;
  return (
    <div className={styles.manager}>
      {notice && (
        <p className="form-message" role="status">
          {ar ? notice.ar : notice.en}
        </p>
      )}
      <form action={uploadMediaAction} encType="multipart/form-data" className={styles.upload}>
        <div className={styles.uploadField}>
          <label htmlFor="media-file">{ar ? "رفع ملف جديد إلى مكتبة الوسائط" : "Upload a new file to the media library"}</label>
          <input
            id="media-file"
            name="file"
            type="file"
            required
            accept=".pdf,.jpg,.jpeg,.png,.webp,.mp3,.wav,.mp4,.webm,application/pdf,image/jpeg,image/png,image/webp,audio/mpeg,audio/wav,video/mp4,video/webm"
          />
          <small>{ar ? "الحد الأقصى 50 ميغابايت. الأنواع المسموحة: PDF وJPG وPNG وWebP وMP3 وWAV وMP4 وWebM. يُتحقق من النوع والحجم على الخادم." : "Max 50 MB. Allowed: PDF, JPG, PNG, WebP, MP3, WAV, MP4, WebM. Type and size are validated on the server."}</small>
        </div>
        <button className="button button-primary" type="submit">
          {ar ? "رفع الملف" : "Upload file"}
        </button>
      </form>
      {assets.length === 0 ? (
        <div className={styles.empty}>
          <h2>{ar ? "لا توجد ملفات وسائط بعد" : "No media files yet"}</h2>
          <p>{ar ? "ارفع أول ملف من النموذج أعلاه — سيظهر هنا فور حفظه، ويُسلَّم برابط موقّت قصير الصلاحية." : "Upload the first file with the form above — it will appear here once saved, delivered by a short-lived signed URL."}</p>
        </div>
      ) : (
        <ul className={styles.list}>
          {assets.map((asset) => (
            <li key={asset.id} className={styles.row}>
              <div className={styles.rowMain}>
                <span className={styles.fileName} dir="ltr">
                  {asset.file_name}
                </span>
                <span className={styles.rowMeta}>
                  {asset.mime_type} · {formatBytes(asset.byte_size)} · {formatDate(asset.created_at)} · {asset.is_private ? (ar ? "خاص" : "Private") : (ar ? "عام" : "Public")}
                </span>
                <span className={styles.rowPath} dir="ltr">
                  {asset.storage_path}
                </span>
              </div>
              <div className={styles.rowActions}>
                <a className="button button-secondary button-small" href={`/api/media/${asset.id}`} target="_blank" rel="noreferrer">
                  {ar ? "عرض / تنزيل" : "View / download"}
                </a>
                <button className="button button-danger button-small" type="button" onClick={() => setConfirmAsset(asset)}>
                  {ar ? "حذف" : "Delete"}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {confirmAsset && (
        <FloatingWindow title={ar ? "تأكيد حذف الملف" : "Confirm file deletion"} onClose={() => setConfirmAsset(null)} closeLabel={ar ? "إغلاق" : "Close"} dir="rtl" width={520}>
          <p className={styles.confirmText}>
            {ar ? "هل تريد حذف هذا الملف نهائيًا؟ سيُحذف الملف من التخزين وسجله من قاعدة البيانات، ولا يمكن استعادته." : "Delete this file permanently? It will be removed from storage and its database record, and cannot be restored."}
          </p>
          <p className={styles.confirmName} dir="ltr">
            {confirmAsset.file_name}
          </p>
          <FloatingWindowActions>
            <form action={deleteMediaAction}>
              <input type="hidden" name="asset_id" value={confirmAsset.id} />
              <button className="button button-danger" type="submit">
                {ar ? "حذف نهائيًا" : "Delete permanently"}
              </button>
            </form>
            <button className="button button-secondary" type="button" onClick={() => setConfirmAsset(null)}>
              {ar ? "إلغاء" : "Cancel"}
            </button>
          </FloatingWindowActions>
        </FloatingWindow>
      )}
    </div>
  );
}
