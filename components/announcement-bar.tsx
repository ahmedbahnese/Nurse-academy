"use client";

// Announcement / alert bar (Batch 19 Website CMS). The server passes the
// published announcement; visibility is decided here so the time window
// and audience stay correct even on ISR-cached pages:
// - window: checked against the visitor's clock at render.
// - audience "guests"/"students": resolved via the existing /api/me
//   client pattern (same as the header avatar) — no server cookie read,
//   so public pages keep their ISR. "all" shows immediately.
// Dismissal is per-announcement (sessionStorage keyed by its text), so a
// new announcement is never hidden by an old dismissal.

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useLanguage } from "@/components/language-provider";
import { isAnnouncementActive, type SiteSettings } from "@/lib/site-settings";

type Announcement = SiteSettings["announcement"];

export function AnnouncementBar({ announcement }: { announcement: Announcement }) {
  const { locale } = useLanguage();
  const ar = locale === "ar";
  const [audienceOk, setAudienceOk] = useState(announcement.audience === "all");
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

  useEffect(() => {
    if (announcement.audience === "all") return;
    let cancelled = false;
    fetch("/api/me", { credentials: "same-origin" })
      .then((response) => (response.ok ? response.json() : { user: null }))
      .then((data: { user?: unknown }) => {
        if (cancelled) return;
        const signedIn = Boolean(data.user);
        setAudienceOk(announcement.audience === "students" ? signedIn : !signedIn);
      })
      .catch(() => {
        if (!cancelled) setAudienceOk(announcement.audience === "guests");
      });
    return () => {
      cancelled = true;
    };
  }, [announcement.audience]);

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
