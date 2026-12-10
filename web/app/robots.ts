import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// Every crawler, AI assistants included, may read the public pages. Other hosts (the API host
// the iPhone app uses, preview deployments) answer with their own disallow-all robots.txt from
// proxy.ts, so only www.aitokenmaxxing.co is indexed.

const PRIVATE = ["/api/", "/profile", "/connect", "/auth/", "/reset-password"];

// Search and answer engines named outright, so a crawler that only reads its own group still
// gets the same rules. A crawler that matches a named group ignores the "*" group.
const AI_CRAWLERS = [
  "OAI-SearchBot",
  "ChatGPT-User",
  "GPTBot",
  "Claude-SearchBot",
  "Claude-User",
  "ClaudeBot",
  "PerplexityBot",
  "Perplexity-User",
  "Google-Extended",
  "Applebot",
  "Applebot-Extended",
  "Bingbot",
  "DuckAssistBot",
  "Amazonbot",
  "Meta-ExternalAgent",
  "MistralAI-User",
  "CCBot",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: PRIVATE },
      { userAgent: AI_CRAWLERS, allow: "/", disallow: PRIVATE },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
