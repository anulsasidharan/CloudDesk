/** Public base URL, inlined at build time (NEXT_PUBLIC_*). Used for canonical, sitemap and Open Graph. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
