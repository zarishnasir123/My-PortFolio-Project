/** The public address of this site, for canonical links, the sitemap and link previews. */
export const SITE_URL = new URL(
  process.env.NEXT_PUBLIC_SITE_URL ||
    // Vercel sets this one itself.
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : "http://localhost:3000"),
);
