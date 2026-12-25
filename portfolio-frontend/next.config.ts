import type { NextConfig } from "next";

/** Where Django runs, with its URL prefix if it has one. Only its pictures may be loaded from there. */
const api = process.env.API_BASE_URL ? new URL(process.env.API_BASE_URL) : null;

/**
 * What a page may do beyond its own content. It leaves out script-src: that needs a new
 * random number in every answer, and then no page could be a static file any more.
 */
const CONTENT_SECURITY_POLICY = [
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "object-src 'none'",
].join("; ");

const nextConfig: NextConfig = {
  // Pages are built as static files, and "use cache" says how long each part of
  // them stays fresh. See src/lib/api/cache.ts.
  cacheComponents: true,
  partialPrefetching: true,

  // Without these two, next dev writes an AGENTS.md into this folder on every start.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
    // The dashboard uploads pictures. Django takes 2 MB, and the rest of the form needs a little.
    serverActions: { bodySizeLimit: "3mb" },
  },

  poweredByHeader: false,

  images: {
    remotePatterns: api
      ? [
          {
            protocol: api.protocol === "https:" ? "https" : "http",
            hostname: api.hostname,
            port: api.port,
            pathname: `${api.pathname.replace(/\/$/, "")}/api/v1/**`,
            search: "",
          },
        ]
      : [],
    // Next.js refuses to load pictures from a private address. While developing, Django has one.
    dangerouslyAllowLocalIP: api ? ["localhost", "127.0.0.1"].includes(api.hostname) : false,
  },

  async redirects() {
    // The list of projects is a part of the landing page.
    return [{ source: "/projects", destination: "/#projects", permanent: false }];
  },

  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: CONTENT_SECURITY_POLICY },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
      {
        // A day in the browser, then a week in which the old file may still show
        // while the new one loads. That is why a changed file needs a new name.
        source: "/:folder(avatar|story|cursor)/:file*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" },
        ],
      },
    ];
  },
};

export default nextConfig;
