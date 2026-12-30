// Cookie-free public Supabase client — Batch 8.
//
// The SSR client (lib/supabase/server.ts) reads cookies(), which opts any
// page that uses it into dynamic rendering — that is why the catalog stayed
// slow (measured TTFB ~2.8s) even after adding `revalidate`. Public pages
// that show the same data to every visitor (the catalog: published courses
// only) use this client instead, so they can be cached (ISR) and served
// fast. It uses the same publishable key as the browser and the anon role,
// so it can only read what the public RLS policies allow.
//
// NEVER use this for user-specific data (enrollments, progress, exams,
// messages): that always goes through the SSR client with the user's
// session.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Batch 31: typed like the SSR client (untyped schema). The default
// generic made rows from tables outside the generated types resolve to
// `never`, which broke tsc when public pages moved to this client.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let publicClient: SupabaseClient<any, any, any> | null = null;

export function createPublicClient() {
  if (!publicClient) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !key) throw new Error("Supabase public environment variables are missing.");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    publicClient = createClient<any, any, any>(url, key);
  }
  return publicClient;
}
