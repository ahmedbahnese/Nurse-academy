/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  typedRoutes: false,
  async redirects() {
    // People type /register; the real route is /signup.
    return [{ source: "/register", destination: "/signup", permanent: false }];
  },
  // ESLint runs during builds (lint fixes landed 2026-11-30, so the
  // `ignoreDuringBuilds` flag was removed): the build fails on new
  // violations again. Lint is also enforced via `pnpm lint`.
  experimental: {
    serverActions: {
      // Preview forwards server actions through the stable internal app origin.
      allowedOrigins: ["127.0.0.1:3000"]
    }
  }
};

export default nextConfig;
