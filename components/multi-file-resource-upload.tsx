"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import styles from "./multi-file-resource-upload.module.css";

// Multi-file lesson-resource upload. Each selected file becomes a queue item
// uploaded with its own XMLHttpRequest (fetch has no upload-progress events),
// so every file gets an independent progress bar, cancel and retry.
// Server-side validation is authoritative (MIME allowlist + 50 MB); the
// client pre-check below only surfaces an obvious rejection early and is
// never trusted.
//
// Batch 31B direct-to-storage flow (fixes >~4.5 MB files dying at the
// Vercel function body limit when proxied through the API route):
//   1. POST /api/instructor/upload-url  -> signed upload URL (JSON only)
//   2. XHR PUT the bytes straight to storage (progress = 0-95%)
//   3. POST /api/instructor/upload-complete -> verifies + inserts the row
// If step 1/2 fails and the file is small enough for the old proxied
// route (<= 4 MB), fall back to POST /api/instructor/upload-resource once.
// No fallback after a successful PUT (step 3 failure retries the whole
// direct flow instead, so no duplicate object+row pair is created).
const ACCEPT = "application/pdf,image/jpeg,image/png,image/webp,audio/mpeg,audio/wav,video/mp4,video/webm";
const ALLOWED_MIME_TYPES = new Set(ACCEPT.split(","));
const MAX_BYTES = 50 * 1024 * 1024;
const FALLBACK_MAX_BYTES = 4 * 1024 * 1024;

type Status = "queued" | "uploading" | "done" | "failed" | "cancelled";
type QueueItem = { key: string; name: string; size: number; status: Status; progress: number; error: string };
type Props = { courseId: string; lessonId: string; isEnglish: boolean };

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function errorMessage(code: string, isEnglish: boolean) {
  const messages: Record<string, [string, string]> = {
    "file-invalid": ["الملف غير صالح أو يتجاوز 50 ميغابايت.", "File is invalid or over 50 MB."],
    "file-type-invalid": ["نوع الملف غير مسموح به.", "File type is not allowed."],
    "file-upload-error": ["تعذر رفع الملف إلى التخزين.", "Could not upload the file to storage."],
    "resource-save-error": ["تعذر حفظ سجل المورد.", "Could not save the resource record."],
    forbidden: ["غير مصرّح بهذه الدورة.", "Not allowed for this course."],
    invalid: ["طلب رفع غير صالح.", "Invalid upload request."],
    unauthenticated: ["انتهت الجلسة، سجّل الدخول مجددًا.", "Session expired, please sign in again."],
    "uploads-disabled": ["الرفع موقوف مؤقتًا لحماية الحد المجاني.", "Uploads are paused to protect the free tier."],
    "storage-budget": ["وصل التخزين إلى حد الأمان المجاني — احذف ملفات قديمة أو راجع الإدارة.", "Storage reached the free-tier safety budget — delete old files or contact admin."],
    "upload-rate-limit": ["وصلت إلى حد الرفع في الساعة. جرّب لاحقًا.", "Hourly upload limit reached. Try later."],
    "file-too-large": ["الملف أكبر من الحد المسموح.", "File is larger than the allowed limit."],
    "network-error": ["تعذر الاتصال بالخادم.", "Could not reach the server."],
  };
  const entry = messages[code] ?? (isEnglish ? ["Upload failed.", "Upload failed."] : ["فشل الرفع.", "Upload failed."]);
  return isEnglish ? entry[1] : entry[0];
}

export default function MultiFileResourceUpload({ courseId, lessonId, isEnglish }: Props) {
  const router = useRouter();
  const [items, setItems] = useState<QueueItem[]>([]);
  const filesRef = useRef(new Map<string, File>());
  const xhrRef = useRef(new Map<string, XMLHttpRequest>());
  const abortRef = useRef(new Map<string, AbortController>());
  const keyCounter = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const patchItem = (key: string, patch: Partial<QueueItem>) =>
    setItems((prev) => prev.map((item) => (item.key === key ? { ...item, ...patch } : item)));

  // Old proxied route, kept as the small-file fallback (and it still
  // works standalone). Progress here is the whole 0-100%.
  const startLegacyUpload = (item: QueueItem, file: File) => {
    const xhr = new XMLHttpRequest();
    xhrRef.current.set(item.key, xhr);
    const formData = new FormData();
    formData.append("course_id", courseId);
    formData.append("lesson_id", lessonId);
    formData.append("file", file);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) patchItem(item.key, { progress: Math.round((event.loaded / event.total) * 100) });
    };
    xhr.onload = () => {
      xhrRef.current.delete(item.key);
      if (xhr.status >= 200 && xhr.status < 300) {
        patchItem(item.key, { status: "done", progress: 100 });
        router.refresh();
      } else {
        let code = "file-upload-error";
        try { code = (JSON.parse(xhr.responseText) as { error?: string }).error ?? code; } catch { /* keep default */ }
        patchItem(item.key, { status: "failed", error: errorMessage(code, isEnglish) });
      }
    };
    xhr.onerror = () => {
      xhrRef.current.delete(item.key);
      patchItem(item.key, { status: "failed", error: errorMessage("network-error", isEnglish) });
    };
    xhr.onabort = () => {
      xhrRef.current.delete(item.key);
      patchItem(item.key, { status: "cancelled", progress: 0 });
    };
    xhr.open("POST", "/api/instructor/upload-resource");
    xhr.send(formData);
  };

  const startUpload = (item: QueueItem) => {
    const file = filesRef.current.get(item.key);
    if (!file) return;
    patchItem(item.key, { status: "uploading", progress: 0, error: "" });
    const controller = new AbortController();
    abortRef.current.set(item.key, controller);
    const meta = { course_id: courseId, lesson_id: lessonId, file_name: file.name, mime_type: file.type, size: file.size };
    // "put-done" failures must not fall back to the legacy route (the
    // object is already in storage; a legacy upload would duplicate it).
    let stage: "sign" | "put" | "put-done" = "sign";

    const fail = (code: string) => {
      abortRef.current.delete(item.key);
      xhrRef.current.delete(item.key);
      if (stage !== "put-done" && file.size <= FALLBACK_MAX_BYTES && code !== "forbidden" && code !== "unauthenticated" && code !== "uploads-disabled" && code !== "storage-budget" && code !== "upload-rate-limit" && code !== "file-too-large") {
        patchItem(item.key, { progress: 0 });
        startLegacyUpload(item, file);
        return;
      }
      patchItem(item.key, { status: "failed", error: errorMessage(code, isEnglish) });
    };

    void (async () => {
      try {
        const signResponse = await fetch("/api/instructor/upload-url", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(meta),
          signal: controller.signal,
        });
        const signed = (await signResponse.json().catch(() => ({}))) as {
          provider?: string; upload_url?: string; storage_path?: string; headers?: Record<string, string>; error?: string;
        };
        if (!signResponse.ok || !signed.upload_url || !signed.storage_path || !signed.provider) {
          fail(signed.error ?? "file-upload-error");
          return;
        }

        stage = "put";
        await new Promise<void>((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhrRef.current.set(item.key, xhr);
          xhr.upload.onprogress = (event) => {
            // Reserve the last 5% for the finalize call.
            if (event.lengthComputable) patchItem(item.key, { progress: Math.round((event.loaded / event.total) * 95) });
          };
          xhr.onload = () => {
            xhrRef.current.delete(item.key);
            if (xhr.status >= 200 && xhr.status < 300) resolve();
            else reject(new Error("file-upload-error"));
          };
          xhr.onerror = () => { xhrRef.current.delete(item.key); reject(new Error("network-error")); };
          xhr.onabort = () => { xhrRef.current.delete(item.key); reject(new Error("cancelled")); };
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
        patchItem(item.key, { progress: 95 });
        const completeResponse = await fetch("/api/instructor/upload-complete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...meta, storage_path: signed.storage_path, provider: signed.provider }),
          signal: controller.signal,
        });
        const completed = (await completeResponse.json().catch(() => ({}))) as { error?: string };
        abortRef.current.delete(item.key);
        if (!completeResponse.ok) {
          patchItem(item.key, { status: "failed", error: errorMessage(completed.error ?? "resource-save-error", isEnglish) });
          return;
        }
        patchItem(item.key, { status: "done", progress: 100 });
        router.refresh();
      } catch (error) {
        const code = error instanceof Error ? error.message : "network-error";
        if (code === "cancelled" || controller.signal.aborted) {
          abortRef.current.delete(item.key);
          patchItem(item.key, { status: "cancelled", progress: 0 });
          return;
        }
        fail(code === "file-upload-error" || code === "network-error" ? code : "network-error");
      }
    })();
  };

  const addFiles = (fileList: FileList | null) => {
    if (!fileList?.length) return;
    const added: QueueItem[] = [];
    for (const file of Array.from(fileList)) {
      keyCounter.current += 1;
      // Deterministic key from stable inputs only: a per-mount counter plus
      // the file's own identity. No clock read here, so the key is the same
      // no matter when the component re-renders.
      const key = `${keyCounter.current}-${file.name}-${file.size}-${file.lastModified}`;
      filesRef.current.set(key, file);
      // Client pre-check only; the server re-validates MIME + size.
      if (file.size === 0 || file.size > MAX_BYTES) {
        added.push({ key, name: file.name, size: file.size, status: "failed", progress: 0, error: errorMessage("file-invalid", isEnglish) });
      } else if (!ALLOWED_MIME_TYPES.has(file.type)) {
        added.push({ key, name: file.name, size: file.size, status: "failed", progress: 0, error: errorMessage("file-type-invalid", isEnglish) });
      } else {
        added.push({ key, name: file.name, size: file.size, status: "queued", progress: 0, error: "" });
      }
    }
    setItems((prev) => [...prev, ...added]);
    // Auto-start every valid file; failures stay in the queue with retry.
    for (const item of added) if (item.status === "queued") startUpload(item);
    if (inputRef.current) inputRef.current.value = "";
  };

  const cancelItem = (item: QueueItem) => {
    const xhr = xhrRef.current.get(item.key);
    if (item.status === "uploading" && (xhr || abortRef.current.has(item.key))) {
      // Abort whichever stage is in flight (sign/finalize fetch or PUT).
      abortRef.current.get(item.key)?.abort();
      xhr?.abort();
      if (!xhr) patchItem(item.key, { status: "cancelled", progress: 0 });
    } else removeItem(item.key);
  };

  const removeItem = (key: string) => {
    filesRef.current.delete(key);
    xhrRef.current.delete(key);
    abortRef.current.delete(key);
    setItems((prev) => prev.filter((item) => item.key !== key));
  };

  const retryItem = (item: QueueItem) => {
    if (!filesRef.current.has(item.key)) return;
    startUpload({ ...item, status: "queued", progress: 0, error: "" });
  };

  const statusLabel = (item: QueueItem) => {
    if (item.status === "uploading") return isEnglish ? `Uploading ${item.progress}%` : `جارٍ الرفع ${item.progress}٪`;
    if (item.status === "done") return isEnglish ? "Uploaded" : "تم الرفع";
    if (item.status === "failed") return isEnglish ? "Failed" : "فشل";
    if (item.status === "cancelled") return isEnglish ? "Cancelled" : "أُلغي";
    return isEnglish ? "Queued" : "في الانتظار";
  };

  return (
    <div className={styles.uploader}>
      <label className={styles.picker}>
        {isEnglish ? "Private resources (multiple files)" : "موارد خاصة (ملفات متعددة)"}
        <input ref={inputRef} type="file" multiple accept={ACCEPT} onChange={(event) => addFiles(event.target.files)} />
      </label>
      <p className={styles.hint}>
        {isEnglish
          ? "PDF, images, audio or video, up to 50 MB per file. Files stay private in platform storage."
          : "PDF أو صور أو صوت أو فيديو، حتى 50 ميغابايت لكل ملف. تبقى الملفات خاصة داخل تخزين المنصة."}
      </p>
      {items.length > 0 && (
        <ul className={styles.queue}>
          {items.map((item) => (
            <li key={item.key} className={`${styles.queueItem} ${item.status === "done" ? styles["status-done"] : item.status === "failed" ? styles["status-failed"] : ""}`}>
              <div className={styles.fileInfo}>
                <strong>{item.name}</strong>
                <small>
                  {formatSize(item.size)} · {statusLabel(item)}
                </small>
                {item.error && <small className={styles.errorText}>{item.error}</small>}
              </div>
              {(item.status === "uploading" || item.status === "queued") && (
                <div className={styles.progressTrack} role="progressbar" aria-valuenow={item.progress} aria-valuemin={0} aria-valuemax={100}>
                  <div className={styles.progressFill} style={{ width: `${item.progress}%` }} />
                </div>
              )}
              <div className={styles.itemActions}>
                {item.status === "failed" && (
                  <button type="button" className="button button-small button-secondary" onClick={() => retryItem(item)}>
                    {isEnglish ? "Retry" : "إعادة المحاولة"}
                  </button>
                )}
                {item.status === "cancelled" && (
                  <button type="button" className="button button-small button-secondary" onClick={() => retryItem(item)}>
                    {isEnglish ? "Retry" : "إعادة المحاولة"}
                  </button>
                )}
                {(item.status === "uploading" || item.status === "queued") && (
                  <button type="button" className="button button-small button-danger" onClick={() => cancelItem(item)}>
                    {isEnglish ? "Cancel" : "إلغاء"}
                  </button>
                )}
                {(item.status === "done" || item.status === "failed" || item.status === "cancelled") && (
                  <button type="button" className="button button-small" onClick={() => removeItem(item.key)} aria-label={isEnglish ? `Remove ${item.name}` : `إزالة ${item.name}`}>
                    ✕
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
