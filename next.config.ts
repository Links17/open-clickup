import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // `next start` gzip/brotli. API JSON is also gzipped in `route()` for next dev.
  compress: true,
  // Feishu OAuth callback uses 127.0.0.1; Next treats that as a different origin from localhost.
  allowedDevOrigins: ["127.0.0.1"],
  // Pin the workspace root to this project (multiple lockfiles exist on the machine).
  turbopack: {
    root: __dirname,
  },
  // Keep Prisma client + pg out of the client bundle.
  serverExternalPackages: ["@prisma/client", "@prisma/adapter-pg", "pg"],
  // Baseline security headers on every response.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-DNS-Prefetch-Control", value: "off" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), interest-cohort=()",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
