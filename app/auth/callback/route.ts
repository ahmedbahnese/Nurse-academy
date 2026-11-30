import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { SITE_URL } from "@/lib/seo";

function privateRedirect(path: string) {
  const response = NextResponse.redirect(new URL(path, SITE_URL));
  response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  return response;
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  if (!code) {
    return privateRedirect("/login?error=confirmation");
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!supabaseUrl || !supabaseKey) {
    return privateRedirect("/login?error=configuration");
  }

  const requestedNext = request.nextUrl.searchParams.get("next");
  const next = requestedNext && requestedNext.startsWith("/") && !requestedNext.startsWith("//") && !requestedNext.startsWith("/\\")
    ? requestedNext
    : "/dashboard";
  const response = privateRedirect(next);
  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookieOptions: { sameSite: "none", secure: true },
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) => {
          request.cookies.set(name, value);
          response.cookies.set(name, value, { ...options, sameSite: "none", secure: true });
        });
      }
    }
  });

  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    return privateRedirect("/login?error=confirmation");
  }

  return response;
}
