import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// Every crawler, AI assistants included, may read the public pages. Other hosts (the API host
// the iPhone app uses, preview deployments) answer with their own disallow-all robots.txt from
// proxy.ts, so only www.aitokenmaxxing.co is indexed.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/api/", "/profile", "/connect", "/auth/", "/reset-password"],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
