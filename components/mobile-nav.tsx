"use client";

// Mobile navigation (Batch 19, Ahmed 2026-12-19): on phone (≤768px) a
// fixed bottom navigation bar AND a side-menu drawer opened from the
// header hamburger. Client component using the existing /api/me pattern
// (same as the header avatar), so ISR/static pages are untouched.
// No destination is lost vs desktop: the drawer carries every CMS menu
// link, the info pages, role dashboards, settings, and log out last in
// red (avatar-menu convention).

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { signOutAction } from "@/app/auth/actions";
import { useLanguage } from "@/components/language-provider";
import {
  DEFAULT_SITE_SETTINGS,
  visibleSorted,
  type SiteSettings
} from "@/lib/site-settings";

type MeUser = { id: string; displayName: string; email: string; roles: string[] } | null;

const ICONS: Record<string, React.ReactNode> = {
  home: <path d="M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1Z" />,
  courses: <path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2Zm0 14a2 2 0 0 1 2-2h13" />,
  academies: <path d="M3 21h18M5 21V10m4.5 11V10m5 11V10M19 21V10M3 10l9-6 9 6Z" />,
  login: <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 8l4 4-4 4m4-4H3" />,
  dashboard: <path d="M4 4h7v7H4Zm9 0h7v4h-7ZM4 13h7v7H4Zm9-2h7v9h-7Z" />,
  bell: <path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 3h-15Zm4 3a2.2 2.2 0 0 0 4 0" />,
  account: <path d="M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Zm-7 9a7 7 0 0 1 14 0" />,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />
};

function Icon({ name }: { name: string }) {
  return (
    <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {ICONS[name]}
    </svg>
  );
}

/** Hamburger button for the site header (phone only, via CSS). */
export function MobileMenuButton() {
  const { locale } = useLanguage();
  return (
    <button
      type="button"
      className="mobile-menu-button"
      aria-label={locale === "ar" ? "فتح القائمة الجانبية" : "Open side menu"}
      onClick={() => window.dispatchEvent(new CustomEvent("na-open-mobile-drawer"))}
    >
      <Icon name="menu" />
    </button>
  );
}

export function MobileNav({
  identity = DEFAULT_SITE_SETTINGS.identity,
  menu = DEFAULT_SITE_SETTINGS.menu
}: {
  identity?: SiteSettings["identity"];
  menu?: SiteSettings["menu"];
}) {
  const pathname = usePathname();
  const { locale } = useLanguage();
  const ar = locale === "ar";
  const [user, setUser] = useState<MeUser | undefined>(undefined);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/me", { credentials: "same-origin" })
      .then((response) => (response.ok ? response.json() : { user: null }))
      .then((data: { user?: MeUser }) => {
        if (!cancelled) setUser(data.user ?? null);
      })
      .catch(() => {
        if (!cancelled) setUser(null);
      });
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  useEffect(() => {
    const open = () => setDrawerOpen(true);
    window.addEventListener("na-open-mobile-drawer", open);
    return () => window.removeEventListener("na-open-mobile-drawer", open);
  }, []);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDrawerOpen(false);
    };
    document.addEventListener("keydown", onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [drawerOpen]);

  // Never inside the CMS draft-preview iframe.
  if (pathname.startsWith("/admin/website-cms/preview")) return null;

  const roles = user?.roles ?? [];
  const dashboardHref = roles.includes("admin")
    ? "/admin"
    : roles.includes("teacher")
      ? "/dashboard/instructor"
      : "/dashboard";

  const bottomItems = user
    ? [
        { href: "/", label: ar ? "الرئيسية" : "Home", icon: "home" },
        { href: "/catalog", label: ar ? "الدورات" : "Courses", icon: "courses" },
        { href: dashboardHref, label: ar ? "لوحتي" : "My dashboard", icon: "dashboard" },
        { href: "/dashboard/notifications", label: ar ? "الإشعارات" : "Notifications", icon: "bell" },
        { href: "/account/settings", label: ar ? "حسابي" : "Account", icon: "account" }
      ]
    : [
        { href: "/", label: ar ? "الرئيسية" : "Home", icon: "home" },
        { href: "/catalog", label: ar ? "الدورات" : "Courses", icon: "courses" },
        { href: "/academies", label: ar ? "الأكاديميات" : "Academies", icon: "academies" },
        { href: "/login", label: ar ? "دخول" : "Sign in", icon: "login" }
      ];

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

  const drawerLinks: Array<{ href: string; label: string }> = [
    { href: "/", label: ar ? "الرئيسية" : "Home" },
    ...visibleSorted(menu).map((link) => ({
      href: link.url,
      label: ar ? link.labelAr || link.labelEn : link.labelEn || link.labelAr
    })),
    { href: "/about", label: ar ? "عن المنصة" : "About" },
    { href: "/help", label: ar ? "المساعدة" : "Help" },
    { href: "/faq", label: ar ? "الأسئلة الشائعة" : "FAQ" },
    { href: "/contact", label: ar ? "تواصل معنا" : "Contact" },
    { href: "/privacy", label: ar ? "الخصوصية" : "Privacy" },
    { href: "/terms", label: ar ? "الشروط" : "Terms" }
  ];
  // De-duplicate by href, keeping first (CMS menu wins over defaults).
  const seen = new Set<string>();
  const uniqueDrawerLinks = drawerLinks.filter((link) => {
    if (seen.has(link.href)) return false;
    seen.add(link.href);
    return true;
  });

  const accountLinks: Array<{ href: string; label: string }> = user
    ? [
        { href: dashboardHref, label: ar ? "لوحتي" : "My dashboard" },
        ...(roles.includes("admin")
          ? [
              { href: "/admin/website-cms", label: ar ? "إدارة محتوى الموقع" : "Website CMS" },
              { href: "/admin/cms", label: ar ? "محرر الصفحات" : "Pages editor" },
              { href: "/dashboard/academy-manager", label: ar ? "لوحة مدير الأكاديمية" : "Academy manager" }
            ]
          : []),
        ...(roles.includes("teacher") && !roles.includes("admin")
          ? [{ href: "/dashboard/instructor", label: ar ? "لوحة المدرس" : "Instructor dashboard" }]
          : []),
        { href: "/dashboard/notifications", label: ar ? "الإشعارات" : "Notifications" },
        { href: "/dashboard/messages", label: ar ? "الرسائل" : "Messages" },
        { href: "/account/settings", label: ar ? "إعدادات الحساب" : "Account settings" }
      ]
    : [
        { href: "/login", label: ar ? "دخول حسابك" : "Sign in" },
        { href: "/signup", label: ar ? "إنشاء حساب مجاني" : "Create free account" }
      ];

  return (
    <>
      <nav className="mobile-bottom-nav" aria-label={ar ? "التنقل السفلي" : "Bottom navigation"}>
        {bottomItems.map((item) => (
          <Link
            key={item.href + item.icon}
            href={item.href}
            className={isActive(item.href) ? "mobile-bottom-item is-active" : "mobile-bottom-item"}
            aria-current={isActive(item.href) ? "page" : undefined}
          >
            <Icon name={item.icon} />
            <span>{item.label}</span>
          </Link>
        ))}
      </nav>

      {drawerOpen ? (
        <div className="mobile-drawer-backdrop" onClick={() => setDrawerOpen(false)}>
          <aside
            className="mobile-drawer"
            role="dialog"
            aria-modal="true"
            aria-label={ar ? "القائمة الجانبية" : "Side menu"}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mobile-drawer-head">
              <span className="brand-name">
                <strong>{ar ? identity.siteNameAr : identity.siteNameEn}</strong>
                <span>{ar ? identity.taglineAr : identity.taglineEn}</span>
              </span>
              <button
                type="button"
                className="mobile-drawer-close"
                aria-label={ar ? "إغلاق القائمة" : "Close menu"}
                onClick={() => setDrawerOpen(false)}
              >
                ×
              </button>
            </div>
            {user ? (
              <p className="mobile-drawer-user">
                <strong>{user.displayName || user.email}</strong>
                {user.displayName && user.email ? <span>{user.email}</span> : null}
              </p>
            ) : null}
            <nav className="mobile-drawer-nav" aria-label={ar ? "روابط الموقع" : "Site links"}>
              {uniqueDrawerLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className={isActive(link.href) ? "is-active" : undefined}
                  onClick={() => setDrawerOpen(false)}
                >
                  {link.label}
                </Link>
              ))}
            </nav>
            <nav className="mobile-drawer-nav mobile-drawer-account" aria-label={ar ? "روابط الحساب" : "Account links"}>
              {accountLinks.map((link) => (
                <Link key={link.href} href={link.href} onClick={() => setDrawerOpen(false)}>
                  {link.label}
                </Link>
              ))}
            </nav>
            {user ? (
              <form action={signOutAction} className="mobile-drawer-logout">
                <button type="submit">{ar ? "تسجيل الخروج" : "Log out"}</button>
              </form>
            ) : null}
          </aside>
        </div>
      ) : null}
    </>
  );
}
