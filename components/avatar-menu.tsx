"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { switchAccountAction, signOutAction } from "@/app/auth/actions";
import { AccountAvatar, hasLocalAccountAvatar, removeLocalAccountAvatar, saveLocalAccountAvatar } from "@/components/account-avatar";
import { AccountSettings } from "@/components/account-settings";
import { FloatingWindow } from "@/components/floating-window";
import { useLanguage } from "@/components/language-provider";
import { validateAvatarFile, type AvatarFileError } from "@/lib/avatar-upload";

export type AvatarMenuUser = {
  id: string;
  displayName: string;
  email: string;
  preferredLanguage: "ar" | "en";
};

/**
 * WhatsApp-style avatar menu (Batch 14), shared by the site header and
 * the dashboard top bars so the account controls behave the same
 * everywhere:
 *
 * - A profile header: big circular photo (click it — or the camera badge
 *   — to change the photo; the photo is local to this browser only,
 *   never uploaded), name + email underneath.
 * - Menu rows with icons: My dashboard, Account settings, Switch account.
 * - Account settings opens the same form as a draggable floating window.
 * - Log out sits at the very bottom, after a divider, like WhatsApp.
 *
 * The menu closes on an outside click or Escape. The photo change
 * reuses the account settings page's rules (PNG/JPEG/WebP, max 250 KB).
 */
export function AvatarMenu({ user }: { user: AvatarMenuUser }) {
  const { locale } = useLanguage();
  const ar = locale === "ar";
  const copy = ar
    ? { menu: "قائمة الحساب", dashboard: "لوحتي", settings: "إعدادات الحساب", switchAccount: "تبديل الحساب", signOut: "تسجيل الخروج", changePhoto: "تغيير الصورة", removePhoto: "إزالة الصورة", photoSaved: "حُفظت الصورة على هذا الجهاز فقط.", photoRemoved: "أُزيلت الصورة من هذا الجهاز.", photoType: "اختاري PNG أو JPEG أو WebP.", photoSize: "الصورة أكبر من 250 كيلوبايت.", photoRead: "تعذرت قراءة الصورة." }
    : { menu: "Account menu", dashboard: "My dashboard", settings: "Account settings", switchAccount: "Switch account", signOut: "Log out", changePhoto: "Change photo", removePhoto: "Remove photo", photoSaved: "Photo saved on this device only.", photoRemoved: "Photo removed from this device.", photoType: "Choose a PNG, JPEG, or WebP image.", photoSize: "The image is larger than 250 KB.", photoRead: "The image could not be read." };

  const [menuOpen, setMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [photoMessage, setPhotoMessage] = useState("");
  const [hasPhoto, setHasPhoto] = useState(false);
  const menuWrapRef = useRef<HTMLDivElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const displayName = user.displayName.trim() || user.email.split("@")[0] || "";

  // Track whether a local photo exists (it can also change from the
  // settings window, which fires the same update event).
  useEffect(() => {
    const refresh = () => setHasPhoto(hasLocalAccountAvatar(user.id));
    refresh();
    window.addEventListener("nurse-academy:avatar-updated", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("nurse-academy:avatar-updated", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [user.id]);

  // Close the menu on an outside click or Escape.
  useEffect(() => {
    if (!menuOpen) return;
    function onPointerDown(event: MouseEvent) {
      if (menuWrapRef.current && !menuWrapRef.current.contains(event.target as Node)) setMenuOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setMenuOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  function photoErrorMessage(error: AvatarFileError): string {
    return error === "too-large" ? copy.photoSize : copy.photoType;
  }

  function changePhoto(event: ChangeEvent<HTMLInputElement>) {
    setPhotoMessage("");
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const error = validateAvatarFile(file);
    if (error) {
      setPhotoMessage(photoErrorMessage(error));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        setPhotoMessage(copy.photoRead);
        return;
      }
      try {
        saveLocalAccountAvatar(user.id, reader.result);
        setPhotoMessage(copy.photoSaved);
      } catch {
        setPhotoMessage(copy.photoRead);
      }
    };
    reader.onerror = () => setPhotoMessage(copy.photoRead);
    reader.readAsDataURL(file);
  }

  function removePhoto() {
    try {
      removeLocalAccountAvatar(user.id);
      setPhotoMessage(copy.photoRemoved);
    } catch {
      setPhotoMessage(copy.photoRead);
    }
  }

  return (
    <div className="avatar-menu-wrap" ref={menuWrapRef}>
      <button
        type="button"
        className="avatar-menu-button"
        aria-label={copy.menu}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        onClick={() => setMenuOpen((open) => !open)}
      >
        <AccountAvatar userId={user.id} name={displayName} className="header-avatar" />
      </button>
      {menuOpen && (
        <div className="avatar-menu avatar-menu-profile" role="menu">
          <div className="avatar-menu-profile-header">
            <button
              type="button"
              className="avatar-menu-photo-button"
              onClick={() => photoInputRef.current?.click()}
              aria-label={copy.changePhoto}
              title={copy.changePhoto}
            >
              <AccountAvatar userId={user.id} name={displayName} className="avatar-menu-photo" />
              <span className="avatar-menu-photo-badge" aria-hidden="true">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" /><circle cx="12" cy="13" r="4" /></svg>
              </span>
            </button>
            <input ref={photoInputRef} type="file" accept="image/png,image/jpeg,image/webp" onChange={changePhoto} className="sr-only" aria-label={copy.changePhoto} />
            <strong>{displayName}</strong>
            <span dir="ltr">{user.email}</span>
            {hasPhoto && (
              <button type="button" className="avatar-menu-remove-photo" onClick={removePhoto}>{copy.removePhoto}</button>
            )}
            {photoMessage && <p className="avatar-menu-photo-message" role="status">{photoMessage}</p>}
          </div>
          <Link role="menuitem" className="avatar-menu-item" href="/dashboard" onClick={() => setMenuOpen(false)}>
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" /></svg>
            <span>{copy.dashboard}</span><span className="avatar-menu-chevron" aria-hidden="true">›</span>
          </Link>
          <button
            type="button"
            role="menuitem"
            className="avatar-menu-item"
            onClick={() => {
              setMenuOpen(false);
              setSettingsOpen(true);
            }}
          >
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" /></svg>
            <span>{copy.settings}</span><span className="avatar-menu-chevron" aria-hidden="true">›</span>
          </button>
          <form action={switchAccountAction}>
            <button type="submit" role="menuitem" className="avatar-menu-item">
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5" /></svg>
              <span>{copy.switchAccount}</span><span className="avatar-menu-chevron" aria-hidden="true">›</span>
            </button>
          </form>
          <div className="avatar-menu-divider" aria-hidden="true" />
          <form action={signOutAction}>
            <button type="submit" role="menuitem" className="avatar-menu-item avatar-menu-item-danger">
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" /></svg>
              <span>{copy.signOut}</span>
            </button>
          </form>
        </div>
      )}
      {settingsOpen && (
        <FloatingWindow
          title={ar ? "إعدادات الحساب" : "Account settings"}
          onClose={() => setSettingsOpen(false)}
          closeLabel={ar ? "إغلاق" : "Close"}
          width={640}
          dir={ar ? "rtl" : "ltr"}
        >
          <AccountSettings
            variant="window"
            userId={user.id}
            displayName={user.displayName}
            email={user.email}
            locale={user.preferredLanguage}
          />
        </FloatingWindow>
      )}
    </div>
  );
}
