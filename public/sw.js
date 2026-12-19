// Nurse Academy service worker (Batch 17) — installability + speed.
//
// Deliberately conservative: it only caches immutable static assets
// (Next.js chunks, icons, logo). Pages and API responses are always
// network-first and never stored, so signed-in student data, progress
// and exam state can never be served stale from this device. When the
// network is gone, navigations fall back to a small offline notice.

const CACHE = "nurse-academy-static-v1";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(["/icons/icon-192.png", "/icons/icon-512.png", "/nurse-academy-logo.svg"]))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const isStaticAsset =
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/nurse-academy-logo.svg" ||
    url.pathname === "/og-image.png";

  if (isStaticAsset) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(CACHE).then((cache) => cache.put(request, copy));
            }
            return response;
          })
      )
    );
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(
        () =>
          new Response(
            "<!doctype html><html lang=\"ar\" dir=\"rtl\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>Nurse Academy</title><body style=\"font-family:system-ui;text-align:center;padding:48px 20px;background:#F6F2FA;color:#302a3b\"><h1>Nurse Academy</h1><p>لا يوجد اتصال بالإنترنت الآن. تحقق من الاتصال ثم أعد المحاولة.</p></body></html>",
            { headers: { "Content-Type": "text/html; charset=utf-8" } }
          )
      )
    );
  }
});
