import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      // Private areas only. /messages and /notifications live under
      // /dashboard, so they are covered by that prefix; /auth/callback is
      // covered by /auth/. Public areas (/, /catalog, /academies,
      // /courses, /instructors, /opportunities, /cms, /certificates/verify)
      // stay allowed.
      disallow: ["/admin", "/dashboard", "/auth/", "/login", "/signup", "/account", "/api/", "/forgot-password"]
    },
    sitemap: `${SITE_URL}/sitemap.xml`
  };
}
