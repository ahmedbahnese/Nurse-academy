// PWA manifest (Batch 17) — makes Nurse Academy installable as an app
// from the header install button (Android/Chrome prompt, iOS manual
// Add to Home Screen with the same icon and name).

import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Nurse Academy — أكاديمية التمريض",
    short_name: "Nurse Academy",
    description: "تعليم التمريض والدورات الصحية: فيديو وتشيك ليست وامتحان لكل درس.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    dir: "rtl",
    lang: "ar",
    background_color: "#F6F2FA",
    theme_color: "#5B4BC4",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }
    ]
  };
}
