"use client";

// Announcement / alert bar (Batch 19 Website CMS). The server passes the
// published announcement; visibility is decided here so the time window
// and audience stay correct even on ISR-cached pages:
// - window: checked against the visitor's clock at render.
// - audience "guests"/"students": resolved via the existing /api/me
//   client pattern (same as the header avatar) — no server cookie read,
//   so public pages keep their ISR. "all" shows immediately.
//   "students" means the account's effective roles actually include
//   "student" (/api/me returns roles) — a signed-in teacher/admin
//   without the student role does NOT see it (audit 2026-12-24 M2;
//   it used to be any signed-in user). Role preview narrows those
//   roles server-side, so previewing as a student shows it and
//   previewing as manager/instructor hides it, as a real account
//   of that role would experience.
// Dismissal is per-announcement (sessionStorage keyed by its text), so a
// new announcement is never hidden by an old dismissal.

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { useLanguage } from "@/components/language-provider";
import { isAnnouncementActive, type SiteSettings } from "@/lib/site-settings";
import { useMeUser } from "@/lib/me-client";

type Announcement = SiteSettings["announcement"];

export function AnnouncementBar({ announcement }: { announcement: Announcement }) {
  const { locale } = useLanguage();
  const ar = locale === "ar";
  const meUser = useMeUser();
  const [dismissedNow, setDismissedNow] = useState(false);
  const storageKey = `na-announcement-dismissed:${announcement.textAr}|${announcement.textEn}`;
  // Read the per-announcement dismissal from sessionStorage without an
  // effect setState (server snapshot = not dismissed).
  const dismissedBefore = useSyncExternalStore(
    () => () => {},
    () => {
      try {
        return Boolean(sessionStorage.getItem(storageKey));
      } catch {
        return false;
      }
    },
    () => false
  );
  const dismissed = dismissedNow || dismissedBefore;

  // Shared /api/me cache (lib/me-client) — no extra request per page.
  // undefined = still loading: audience-gated bars stay hidden until known.
  const audienceOk =
    announcement.audience === "all" ||
    (meUser !== undefined &&
      (announcement.audience === "students"
        ? Boolean(meUser && Array.isArray(meUser.roles) && meUser.roles.includes("student"))
        : !meUser));

  if (dismissed || !audienceOk || !isAnnouncementActive(announcement)) return null;

  const text = ar ? announcement.textAr || announcement.textEn : announcement.textEn || announcement.textAr;
  const linkLabel = ar
    ? announcement.linkLabelAr || announcement.linkLabelEn
    : announcement.linkLabelEn || announcement.linkLabelAr;

  return (
    <div className={`announcement-bar announcement-${announcement.level}`} role="status">
      <div className="container announcement-inner">
        <p>{text}</p>
        {announcement.linkUrl && linkLabel ? (
          <Link href={announcement.linkUrl} className="announcement-link">{linkLabel}</Link>
        ) : null}
        <button
          type="button"
          className="announcement-close"
          aria-label={ar ? "إغلاق الإعلان" : "Dismiss announcement"}
          onClick={() => {
            setDismissedNow(true);
            try {
              sessionStorage.setItem(storageKey, "1");
            } catch {
              // ignore
            }
          }}
        >
          ×
        </button>
      </div>
    </div>
  );
}
