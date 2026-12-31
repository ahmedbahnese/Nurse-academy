"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FloatingWindow, FloatingWindowActions } from "@/components/floating-window";
import { deleteMediaAction, uploadMediaAction } from "@/app/admin/media/actions";
import type { MediaAsset } from "@/lib/supabase/types";
import styles from "./media-manager.module.css";

// Batch 33 direct-to-storage flow (fixes >~4.5 MB files dying at the
// Vercel function body limit when proxied through the server action):
//   1. POST /api/admin/media-upload-url      -> signed upload URL (JSON)
//   2. XHR PUT the bytes straight to storage (progress = 0-95%)
//   3. POST /api/admin/media-upload-complete -> verifies + inserts row
// If step 1/2 fails and the file is small enough for the legacy server
// action (<= 4 MB), fall back to it once. No fallback after a successful
// PUT (step 3 failure retries the whole direct flow instead, so no
// duplicate object+row pair is created). Server-side validation is
// authoritative; the client pre-check below is a UX hint only.
const ACCEPT = "application/pdf,image/jpeg,image/png,image/webp,audio/mpeg,audio/wav,video/mp4,video/webm";
const ALLOWED_MIME_TYPES = new Set(ACCEPT.split(","));
const MAX_BYTES = 50 * 1024 * 1024;
const FALLBACK_MAX_BYTES = 4 * 1024 * 1024;

type UploadState =
  | { status: "idle" }
  | { status: "uploading"; progress: number }
  | { status: "done" }
  | { status: "cancelled" }
  | { status: "failed"; error: string };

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
  "invalid-media": { ar: "بيانات الملف غير صالحة.", en: "Invalid file data." },
  forbidden: { ar: "غير مصرّح برفع الوسائط.", en: "Not allowed to upload media." },
  "uploads-disabled": { ar: "الرفع موقوف مؤقتًا لحماية الحد المجاني.", en: "Uploads are paused to protect the free tier." },
  "storage-budget": { ar: "وصل التخزين إلى حد الأمان المجاني — احذف ملفات قديمة أولًا.", en: "Storage reached the free-tier safety budget — delete old files first." },
  "upload-rate-limit": { ar: "وصلت إلى حد الرفع في الساعة. جرّب لاحقًا.", en: "Hourly upload limit reached. Try later." },
  "file-too-large": { ar: "الملف أكبر من الحد المسموح.", en: "File is larger than the allowed limit." },
  unauthenticated: { ar: "انتهت الجلسة، سجّل الدخول مجددًا.", en: "Session expired, please sign in again." }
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
  const router = useRouter();
  const [confirmAsset, setConfirmAsset] = useState<MediaAsset | null>(null);
  const [upload, setUpload] = useState<UploadState>({ status: "idle" });
  const inputRef = useRef<HTMLInputElement>(null);
  const xhrRef = useRef<XMLHttpRequest | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const notice = status ? noticeCopy[status] : null;

  const failWith = (code: string) => {
    const copy = noticeCopy[code];
    setUpload({
      status: "failed",
      error: copy ? (ar ? copy.ar : copy.en) : ar ? "فشل الرفع. أعد المحاولة." : "Upload failed. Try again.",
    });
  };

  const startUpload = (file: File) => {
    // Client pre-check only; the server re-validates MIME + size.
    if (file.size === 0 || file.size > MAX_BYTES) return failWith("file-invalid");
    if (!ALLOWED_MIME_TYPES.has(file.type)) return failWith("file-type-invalid");
    setUpload({ status: "uploading", progress: 0 });
    const controller = new AbortController();
    abortRef.current = controller;
    const meta = { file_name: file.name, mime_type: file.type, size: file.size };
    // "put-done" failures must not fall back to the legacy action (the
    // object is already in storage; a legacy upload would duplicate it).
    let stage: "sign" | "put" | "put-done" = "sign";

    const fail = (code: string) => {
      abortRef.current = null;
      xhrRef.current = null;
      if (stage !== "put-done" && file.size <= FALLBACK_MAX_BYTES && code !== "forbidden" && code !== "unauthenticated" && code !== "uploads-disabled" && code !== "storage-budget" && code !== "upload-rate-limit" && code !== "file-too-large") {
        const formData = new FormData();
        formData.append("file", file);
        // Legacy server action; it always redirects with ?status=…
        void uploadMediaAction(formData).catch((error: unknown) => {
          const digest = (error as { digest?: string })?.digest ?? "";
          if (!digest.startsWith("NEXT_REDIRECT")) failWith(code);
        });
        return;
      }
      failWith(code);
    };

    void (async () => {
      try {
        const signResponse = await fetch("/api/admin/media-upload-url", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(meta),
          signal: controller.signal,
        });
        const signed = (await signResponse.json().catch(() => ({}))) as {
          provider?: string; upload_url?: string; storage_path?: string; headers?: Record<string, string>; error?: string;
        };
        if (!signResponse.ok || !signed.upload_url || !signed.storage_path || !signed.provider) {
          fail(signed.error ?? "media-upload-error");
          return;
        }

        stage = "put";
        await new Promise<void>((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhrRef.current = xhr;
          xhr.upload.onprogress = (event) => {
            // Reserve the last 5% for the finalize call.
            if (event.lengthComputable) {
              setUpload({ status: "uploading", progress: Math.round((event.loaded / event.total) * 95) });
            }
          };
          xhr.onload = () => {
            xhrRef.current = null;
            if (xhr.status >= 200 && xhr.status < 300) resolve();
            else reject(new Error("media-upload-error"));
          };
          xhr.onerror = () => { xhrRef.current = null; reject(new Error("media-upload-error")); };
          xhr.onabort = () => { xhrRef.current = null; reject(new Error("cancelled")); };
          xhr.open("PUT", signed.upload_url as string);
          for (const [name, value] of Object.entries(signed.headers ?? {})) xhr.setRequestHeader(name, value);
          if (signed.provider === "b2") {
            // Raw bytes; Content-Type header was signed server-side.
            xhr.send(file);
          } else {
            // Supabase signed upload: same multipart shape supabase-js
            // uploadToSignedUrl sends (cacheControl + file part).
            const formData = new FormData();
            formData.append("cacheControl", "3600");
            formData.append("", file);
            xhr.send(formData);
          }
        });

        stage = "put-done";
        setUpload({ status: "uploading", progress: 95 });
        const completeResponse = await fetch("/api/admin/media-upload-complete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...meta, storage_path: signed.storage_path, provider: signed.provider }),
          signal: controller.signal,
        });
        const completed = (await completeResponse.json().catch(() => ({}))) as { error?: string };
        abortRef.current = null;
        if (!completeResponse.ok) {
          failWith(completed.error ?? "media-save-error");
          return;
        }
        setUpload({ status: "done" });
        if (inputRef.current) inputRef.current.value = "";
        router.refresh();
      } catch (error) {
        const code = error instanceof Error ? error.message : "media-upload-error";
        if (code === "cancelled" || controller.signal.aborted) {
          abortRef.current = null;
          setUpload({ status: "cancelled" });
          return;
        }
        fail(code === "media-upload-error" ? code : "media-upload-error");
      }
    })();
  };

  const cancelUpload = () => {
    abortRef.current?.abort();
    xhrRef.current?.abort();
    if (!xhrRef.current) setUpload({ status: "cancelled" });
  };

  const uploading = upload.status === "uploading";
  return (
    <div className={styles.manager}>
      {notice && (
        <p className="form-message" role="status">
          {ar ? notice.ar : notice.en}
        </p>
      )}
      <form
        className={styles.upload}
        onSubmit={(event) => {
          event.preventDefault();
          const file = inputRef.current?.files?.[0];
          if (file && !uploading) startUpload(file);
        }}
      >
        <div className={styles.uploadField}>
          <label htmlFor="media-file">{ar ? "رفع ملف جديد إلى مكتبة الوسائط" : "Upload a new file to the media library"}</label>
          <input
            ref={inputRef}
            id="media-file"
            name="file"
            type="file"
            required
            disabled={uploading}
            accept=".pdf,.jpg,.jpeg,.png,.webp,.mp3,.wav,.mp4,.webm,application/pdf,image/jpeg,image/png,image/webp,audio/mpeg,audio/wav,video/mp4,video/webm"
          />
          <small>{ar ? "الحد الأقصى 50 ميغابايت. الأنواع المسموحة: PDF وJPG وPNG وWebP وMP3 وWAV وMP4 وWebM. يُتحقق من النوع والحجم على الخادم." : "Max 50 MB. Allowed: PDF, JPG, PNG, WebP, MP3, WAV, MP4, WebM. Type and size are validated on the server."}</small>
          {upload.status === "uploading" && (
            <div className={styles.progressTrack} role="progressbar" aria-valuenow={upload.progress} aria-valuemin={0} aria-valuemax={100}>
              <div className={styles.progressFill} style={{ width: `${upload.progress}%` }} />
            </div>
          )}
          {upload.status === "uploading" && (
            <small role="status">{ar ? `جارٍ الرفع ${upload.progress}٪` : `Uploading ${upload.progress}%`}</small>
          )}
          {upload.status === "done" && (
            <small role="status">{ar ? "تم رفع الملف وحفظه." : "File uploaded and saved."}</small>
          )}
          {upload.status === "cancelled" && (
            <small role="status">{ar ? "أُلغي الرفع." : "Upload cancelled."}</small>
          )}
          {upload.status === "failed" && (
            <small role="alert" className={styles.errorText}>{upload.error}</small>
          )}
        </div>
        {uploading ? (
          <button className="button button-danger" type="button" onClick={cancelUpload}>
            {ar ? "إلغاء الرفع" : "Cancel upload"}
          </button>
        ) : (
          <button className="button button-primary" type="submit">
            {upload.status === "failed" || upload.status === "cancelled"
              ? ar ? "إعادة المحاولة" : "Retry"
              : ar ? "رفع الملف" : "Upload file"}
          </button>
        )}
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
