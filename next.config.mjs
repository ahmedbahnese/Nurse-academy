/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  typedRoutes: false,
  experimental: {
    serverActions: {
      // Preview forwards server actions through the stable internal app origin.
      allowedOrigins: ["127.0.0.1:3000"]
    }
  }
};

export default nextConfig;
