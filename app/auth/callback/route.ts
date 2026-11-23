import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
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

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    return privateRedirect("/login?error=confirmation");
  }

  return privateRedirect("/dashboard");
}
