import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

/**
 * Current signed-in user for the site header (Batch 13). The header is
 * a client component rendered in the root layout on every page, so it
 * cannot call getCurrentUser() server-side (a dynamic read in the
 * shared layout would flip the whole app dynamic — the Batch 11/12
 * lesson). Instead it fetches this tiny route after hydration; the
 * avatar menu appears for signed-in users, the sign-in link stays for
 * everyone else. Fail-open: any error returns { user: null }.
 */
export async function GET() {
  try {
    const user = await getCurrentUser();
    // Identity answers must never sit in an HTTP cache: the client
    // cache (lib/me-client) is the only reuse layer, and it knows
    // about auth transitions. Batch 26.
    const headers = { "Cache-Control": "private, no-store" };
    if (!user) return NextResponse.json({ user: null }, { headers });
    return NextResponse.json(
      {
        user: {
          id: user.id,
          displayName: user.displayName,
          email: user.email,
          roles: user.roles,
          preferredLanguage: user.preferredLanguage,
        },
      },
      { headers }
    );
  } catch {
    return NextResponse.json(
      { user: null },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  }
}
