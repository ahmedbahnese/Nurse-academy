"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AccountAvatar } from "@/components/account-avatar";
import { AccountSettings } from "@/components/account-settings";
import { FloatingWindow } from "@/components/floating-window";
import { useThemePreference, type ThemePreference } from "@/components/theme-provider";

type Locale = "ar" | "en";

export function DashboardActions({
  userId,
  name,
  locale,
  languagePending = false,
  unreadNotifications = 0,
  onToggleLanguageAction
}: {
  userId: string;
  name: string;
  locale: Locale;
  languagePending?: boolean;
  unreadNotifications?: number;
  onToggleLanguageAction: () => void;
}) {
  const { preference, setPreference } = useThemePreference();
  const [themeOpen, setThemeOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsEmail, setSettingsEmail] = useState<string | null>(null);
  const router = useRouter();
  const ar = locale === "ar";

  // Batch 13: the dashboard avatar opens account settings as a floating
  // window, like the header avatar. The email is not a prop here, so it
  // is read from /api/me on demand; if that fails, fall back to the
  // full settings page instead of a broken window.
  async function openSettings() {
    try {
      const response = await fetch("/api/me", { credentials: "same-origin" });
      const data = response.ok ? await response.json() : { user: null };
      const email = typeof data?.user?.email === "string" ? data.user.email : "";
      if (!email) {
        router.push("/account/settings");
        return;
      }
      setSettingsEmail(email);
      setSettingsOpen(true);
    } catch {
      router.push("/account/settings");
    }
  }
  const themeLabels: Record<ThemePreference, string> = {
    light: ar ? "نهاري" : "Light",
    dark: ar ? "ليلي" : "Dark"
  };
  const themeOptions: ThemePreference[] = ["light", "dark"];

  return <div className="student-top-actions dashboard-actions">
    <button className="student-language" type="button" onClick={onToggleLanguageAction} disabled={languagePending} aria-label={ar ? "تغيير اللغة إلى الإنجليزية" : "Switch language to Arabic"}>
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></svg>
      <span>{ar ? "العربية" : "English"}</span><small aria-hidden="true">⌄</small>
    </button>

    <div className="dashboard-notifications-wrap">
      <button className="student-notifications dashboard-icon-action" type="button" aria-label={ar ? `الإشعارات${unreadNotifications > 0 ? ` — ${unreadNotifications} غير مقروءة` : ""}` : `Notifications${unreadNotifications > 0 ? ` — ${unreadNotifications} unread` : ""}`} aria-expanded={notificationsOpen} aria-haspopup="dialog" onClick={() => setNotificationsOpen((open) => !open)}>
        <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></svg>
        {unreadNotifications > 0 && <span className="dashboard-bell-badge" aria-hidden="true">{unreadNotifications > 99 ? "99+" : unreadNotifications}</span>}
      </button>
      {notificationsOpen && <div className="dashboard-notifications-panel" role="dialog" aria-label={ar ? "حالة الإشعارات" : "Notifications status"}>
        <strong>{ar ? "الإشعارات" : "Notifications"}</strong>
        <p>{ar ? "اطّلع على إشعاراتك وحدّث حالة القراءة من مركز الإشعارات." : "View your notifications and manage read status from the notifications center."}</p>
        <Link href="/dashboard/notifications" onClick={() => setNotificationsOpen(false)}>{ar ? "فتح مركز الإشعارات" : "Open notifications center"}</Link>
      </div>}
    </div>

    <div className="dashboard-theme-wrap">
      <button className="dashboard-theme-toggle dashboard-icon-action" type="button" aria-label={`${ar ? "المظهر" : "Appearance"}: ${themeLabels[preference]}`} title={`${ar ? "المظهر" : "Appearance"}: ${themeLabels[preference]}`} aria-haspopup="menu" aria-expanded={themeOpen} onClick={() => setThemeOpen((open) => !open)}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          {preference === "dark" ? <><path d="M20.5 15.5A8.5 8.5 0 0 1 8.5 3.5 8.7 8.7 0 1 0 20.5 15.5Z" /><path d="M16 3v3M14.5 4.5h3" /></> : <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" /></>}
        </svg>
      </button>
      {themeOpen && <div className="dashboard-theme-menu" role="menu" aria-label={ar ? "خيارات المظهر" : "Appearance options"}>
        {themeOptions.map((option) => <button type="button" role="menuitemradio" aria-checked={preference === option} className={preference === option ? "is-selected" : ""} key={option} onClick={() => { setPreference(option); setThemeOpen(false); }}>
          <span>{themeLabels[option]}</span>{preference === option && <span aria-hidden="true">✓</span>}
        </button>)}
      </div>}
    </div>

    <button type="button" className="student-avatar student-avatar-top dashboard-account-link" aria-label={ar ? "إعدادات الحساب" : "Account settings"} title={ar ? "إعدادات الحساب" : "Account settings"} onClick={openSettings}>
      <AccountAvatar userId={userId} name={name} className="account-avatar-nested" />
    </button>
    {settingsOpen && settingsEmail && (
      <FloatingWindow
        title={ar ? "إعدادات الحساب" : "Account settings"}
        onClose={() => setSettingsOpen(false)}
        closeLabel={ar ? "إغلاق" : "Close"}
        width={640}
        dir={ar ? "rtl" : "ltr"}
      >
        <AccountSettings variant="window" userId={userId} displayName={name} email={settingsEmail} locale={locale} />
      </FloatingWindow>
    )}
  </div>;
}

export function DashboardScrollButtons({ locale }: { locale: Locale }) {
  const ar = locale === "ar";
  return <div className="dashboard-scroll-controls" aria-label={ar ? "التنقل داخل الصفحة" : "Page scroll controls"}>
    <button type="button" aria-label={ar ? "التمرير إلى أعلى الصفحة" : "Scroll to top"} title={ar ? "إلى الأعلى" : "Scroll to top"} onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}>↑</button>
    <button type="button" aria-label={ar ? "التمرير إلى أسفل الصفحة" : "Scroll to bottom"} title={ar ? "إلى الأسفل" : "Scroll to bottom"} onClick={() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "smooth" })}>↓</button>
  </div>;
}
