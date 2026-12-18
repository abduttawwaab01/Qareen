import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* Qareen companion SPA (the offline-first web app) is served statically
     from public/app. It builds with a relative base, so the URL must contain
     a filename or trailing slash: /app → /app/index.html (redirect).
     skipTrailingSlashRedirect stops Next from stripping the slash after
     /app/, whose rewrite serves the same file. Same-origin /api rides along. */
  skipTrailingSlashRedirect: true,
  async redirects() {
    return [{ source: "/app", destination: "/app/index.html", permanent: false }];
  },
  async rewrites() {
    return [{ source: "/app/", destination: "/app/index.html" }];
  },
};

export default nextConfig;
