"use client";

// Signed-in homepage redirect, client-side (Batch 21, audit H4).
//
// The homepage used to be force-dynamic only so the server could check
// the session and redirect signed-in users to their dashboard — every
// guest paid auth + DB queries with no cache. The page is now ISR
// (revalidate=60, cookie-free public client like the catalog), and this
// component preserves the exact same destinations after hydration,
// reading the shared cached /api/me answer (lib/me-client) that the
// header already fetched — no extra request. Guests see the homepage
// immediately from cache; a signed-in visitor sees it briefly until
// the redirect lands.

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useMeUser } from "@/lib/me-client";

export function HomeAuthRedirect() {
  const router = useRouter();
  const user = useMeUser();

  useEffect(() => {
    if (!user) return;
    if (user.roles.includes("admin")) router.replace("/admin");
    else if (user.roles.includes("teacher") || user.roles.includes("student")) router.replace("/dashboard");
    else router.replace("/login?error=unauthorized");
  }, [router, user]);

  return null;
}
