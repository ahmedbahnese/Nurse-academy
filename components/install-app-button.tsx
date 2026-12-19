"use client";

// Install-as-app button for the header (Batch 17, Ahmed 2026-12-19).
//
// - Registers the service worker (installability + static-asset cache).
// - Android/desktop Chrome: captures beforeinstallprompt and the
//   button opens the real install prompt.
// - iPhone/iPad Safari has no prompt API: the button opens a small
//   floating card with the manual steps (Share → Add to Home Screen).
// - Hidden once the app is installed / running standalone.

import { useEffect, useState, useSyncExternalStore } from "react";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const noopSubscribe = () => () => {};
const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (window.navigator as { standalone?: boolean }).standalone === true;
const isIosDevice = () => /iphone|ipad|ipod/i.test(window.navigator.userAgent);

export function InstallAppButton({ ar }: { ar: boolean }) {
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const standalone = useSyncExternalStore(noopSubscribe, isStandalone, () => false);
  const isIos = useSyncExternalStore(noopSubscribe, isIosDevice, () => false);
  const installed = standalone || accepted;

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Registration failure only loses offline/install extras.
      });
    }

    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setAccepted(true);
      setInstallEvent(null);
      setShowHelp(false);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (installed) return null;
  // On non-iOS browsers without a captured prompt (already dismissed,
  // unsupported), still show the button only when a prompt exists;
  // iOS always shows it because manual install is the only path.
  if (!installEvent && !isIos) return null;

  const onClick = async () => {
    if (installEvent) {
      await installEvent.prompt();
      const choice = await installEvent.userChoice;
      if (choice.outcome === "accepted") setAccepted(true);
      setInstallEvent(null);
    } else {
      setShowHelp((value) => !value);
    }
  };

  return (
    <span className="install-app-wrap">
      <button type="button" className="install-app-button" onClick={onClick} aria-label={ar ? "تثبيت التطبيق" : "Install the app"}>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 3v12m0 0 4.5-4.5M12 15 7.5 10.5" />
          <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
        </svg>
        <span>{ar ? "تثبيت التطبيق" : "Install app"}</span>
      </button>
      {showHelp && (
        <span className="install-app-help" role="dialog" aria-label={ar ? "خطوات التثبيت" : "Install steps"}>
          <strong>{ar ? "تثبيت Nurse Academy كتطبيق" : "Install Nurse Academy as an app"}</strong>
          <span>
            {ar
              ? "اضغط زر المشاركة في المتصفح، ثم اختر «إضافة إلى الشاشة الرئيسية»، وبعدها «إضافة». سيظهر الشعار على شاشتك ويفتح كتطبيق."
              : "Tap the browser Share button, choose “Add to Home Screen”, then “Add”. The logo will appear on your home screen and open as an app."}
          </span>
          <button type="button" onClick={() => setShowHelp(false)}>
            {ar ? "فهمت" : "Got it"}
          </button>
        </span>
      )}
    </span>
  );
}
