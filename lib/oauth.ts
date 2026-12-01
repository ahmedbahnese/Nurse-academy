// Social (OAuth) sign-in providers — Batch 7.
//
// The app offers Google, Apple and Microsoft sign-in so nobody has to wait
// for an email confirmation message. Supabase calls the Microsoft provider
// "azure"; the button label shown to users is "Microsoft".
//
// The callback route (/auth/callback) already exchanges the ?code= for a
// session, so no new route is needed. First-time OAuth sign-in creates the
// account through the existing handle_new_user() trigger: Google/Apple/
// Microsoft supply full_name in user metadata, and every new user gets the
// student role only. Providers must be enabled in the Supabase dashboard
// (Authentication → Providers) with each provider's own Client ID + Secret
// before the buttons can succeed; until then the action redirects to
// /login?error=oauth (or /signup?error=oauth) with an honest message.

export const OAUTH_PROVIDERS = ["google", "apple", "azure"] as const;

export type OAuthProvider = (typeof OAUTH_PROVIDERS)[number];

export const OAUTH_PROVIDER_IDS: readonly OAuthProvider[] = OAUTH_PROVIDERS;

/** Strict allowlist parse: anything not exactly one of the three ids is null. */
export function parseOAuthProvider(value: string | null | undefined): OAuthProvider | null {
  if (!value) return null;
  return (OAUTH_PROVIDERS as readonly string[]).includes(value) ? (value as OAuthProvider) : null;
}

/** User-facing brand name for a provider id (Supabase id "azure" = Microsoft). */
export function oauthProviderBrand(provider: OAuthProvider): string {
  switch (provider) {
    case "google":
      return "Google";
    case "apple":
      return "Apple";
    case "azure":
      return "Microsoft";
  }
}
