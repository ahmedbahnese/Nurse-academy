import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function updateSession(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return NextResponse.next({ request });

  // Batch 25: no auth cookie => no session to refresh; skip the
  // getClaims verification on every guest request.
  if (!request.cookies.getAll().some((cookie) => cookie.name.includes("-auth-token"))) {
    return NextResponse.next({ request });
  }
  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, key, {
    cookieOptions: { sameSite: "none", secure: true },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, { ...options, sameSite: "none", secure: true });
        });
      }
    }
  });

  await supabase.auth.getClaims();
  return response;
}
