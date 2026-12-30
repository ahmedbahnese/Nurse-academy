/**
 * Security headers (audit 2026-12-24 M6). Previously only HSTS was
 * present (set by Vercel); it is left to Vercel so the header is not
 * duplicated. Everything below is served on every route.
 *
 * CSP — what the code actually needs, and the honest compromises:
 * - script-src 'unsafe-inline': Next.js App Router emits inline
 *   bootstrap/RSC scripts on every page. Removing it needs a
 *   per-request nonce in middleware, which forces dynamic rendering
 *   and would kill the ISR public pages — not done here. So inline
 *   scripts are allowed; external script hosts are not (no CDN,
 *   analytics, or captcha script exists in the code). Dev only adds
 *   'unsafe-eval' + ws: for HMR/React Refresh; production has neither.
 * - style-src 'unsafe-inline': React inline styles + Next/TipTap
 *   editor styles. External style hosts are not allowed.
 * - img-src https: data: blob:: CMS logo/hero images and avatars are
 *   admin-supplied https URLs or data: URLs; signed Supabase storage
 *   images are https. Any https image host is allowed (compromise —
 *   the CMS accepts arbitrary image URLs by design).
 * - media-src https: blob:: direct lesson videos are arbitrary https
 *   mp4/webm URLs (lib/video.ts accepts any https host) and signed
 *   Supabase storage URLs. Compromise for the same reason.
 * - frame-src 'self' https:: YouTube (youtube-nocookie) and Vimeo
 *   lesson embeds, the same-origin CMS draft-preview iframe, PDF
 *   resources iframed from /api/resources (302 to a signed Supabase
 *   URL) or from an arbitrary external https PDF URL. Restricting to
 *   named hosts would break external-PDF resources, so https: is the
 *   compromise; http:/data:/javascript: frames stay blocked.
 * - connect-src: same-origin API calls (/api/me, /api/translate) plus
 *   the Supabase project (https + wss realtime). Google/Microsoft
 *   sign-in is a top-level redirect through Supabase Auth (server
 *   action), not a fetch, so provider hosts are not needed here;
 *   they are listed in form-action because some browsers check the
 *   OAuth redirect chain against it.
 * - frame-ancestors 'self' + X-Frame-Options SAMEORIGIN: the site
 *   frames itself (CMS preview) but no third party may frame it.
 * - object-src 'none', base-uri 'self': nothing in the code uses
 *   <object>/<embed> or a <base> tag.
 * - upgrade-insecure-requests in production only (it would break
 *   http://localhost development).
 *
 * Permissions-Policy disables device/payment features the site never
 * uses. Features the video embeds delegate (autoplay, fullscreen,
 * picture-in-picture, accelerometer, gyroscope, encrypted-media,
 * clipboard-write) are deliberately NOT restricted here, or the
 * YouTube/Vimeo players would lose them.
 *
 * Auth-cookie SameSite is NOT set here (headers cannot set it). The
 * code sets SameSite=None explicitly in lib/supabase/{client,server,
 * middleware}.ts — changing that to Lax is a separate, deliberate
 * decision (it can affect cross-site preview embedding), not part of
 * this header change.
 */
const SUPABASE_ORIGIN = "https://ujjdrcmdeefwpvfvytbb.supabase.co";
const isDev = process.env.NODE_ENV === "development";

const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' https: data: blob:",
  "font-src 'self' data:",
  `connect-src 'self' ${SUPABASE_ORIGIN} wss://ujjdrcmdeefwpvfvytbb.supabase.co${isDev ? " ws:" : ""}`,
  "media-src 'self' https: blob:",
  "frame-src 'self' https:",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  `form-action 'self' ${SUPABASE_ORIGIN} https://accounts.google.com https://login.microsoftonline.com`,
  "frame-ancestors 'self'",
  ...(isDev ? [] : ["upgrade-insecure-requests"])
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value:
      "camera=(), microphone=(), geolocation=(), payment=(), usb=(), midi=(), bluetooth=(), serial=(), hid=(), display-capture=()"
  }
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  typedRoutes: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  async redirects() {
    // People type /register; the real route is /signup.
    return [{ source: "/register", destination: "/signup", permanent: false }];
  },
  // ESLint runs during builds (lint fixes landed 2026-11-30, so the
  // `ignoreDuringBuilds` flag was removed): the build fails on new
  // violations again. Lint is also enforced via `pnpm lint`.
  experimental: {
    // Batch 31: tree-shake the editor packages (admin/instructor only,
    // never public pages) so only the used TipTap pieces are bundled.
    optimizePackageImports: [
      "@tiptap/react",
      "@tiptap/starter-kit",
      "@tiptap/extension-image",
      "@tiptap/extension-link",
      "@tiptap/extension-table",
      "@tiptap/extension-text-align",
      "@tiptap/extension-underline"
    ],
    serverActions: {
      // Preview forwards server actions through the stable internal app origin.
      allowedOrigins: ["127.0.0.1:3000"]
    }
  }
};

export default nextConfig;
