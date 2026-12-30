import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* Qareen companion SPA (the offline-first web app) is served statically
     from public/app. It builds with a relative base, so the URL must contain
     a filename or trailing slash: /app → /app/index.html (redirect).
     skipTrailingSlashRedirect stops Next from stripping the slash after
     /app/, whose rewrite serves the same file. Same-origin /api rides along. */
  skipTrailingSlashRedirect: true,

  // Prisma's client engine loads its WASM query compiler at runtime from
  // node_modules/.prisma/client. Keep the client external so the generated
  // folder stays intact, and explicitly trace the WASM files into every
  // serverless function (Vercel/Next file tracing does not always detect them).
  serverExternalPackages: ["@prisma/client", "@prisma/adapter-neon"],
  outputFileTracingIncludes: {
    "/*": [
      "./node_modules/.prisma/client/query_compiler_bg.wasm",
      "./node_modules/.prisma/client/query_compiler_bg.js",
    ],
    "/api/**/*": [
      "./node_modules/.prisma/client/query_compiler_bg.wasm",
      "./node_modules/.prisma/client/query_compiler_bg.js",
    ],
  },

  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
  async redirects() {
    return [{ source: "/app", destination: "/app/index.html", permanent: false }];
  },
  async rewrites() {
    return [{ source: "/app/", destination: "/app/index.html" }];
  },
};

export default nextConfig;
