import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

/** The console is authenticated, so crawlers are kept out of it. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/dashboard", "/tickets", "/customers", "/knowledge", "/escalations", "/agents", "/audit", "/settings", "/login", "/signup", "/auth", "/forgot-password", "/reset-password", "/api"],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
