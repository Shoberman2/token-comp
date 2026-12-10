import type { MetadataRoute } from "next";
import { createPublicSupabaseClient } from "@/lib/supabase/server";
import { GUIDES } from "@/lib/guides";
import { SITE_URL } from "@/lib/site";
import { TOOLS } from "@/lib/tools";

export const revalidate = 3600;

// When the tool pages and getting-started copy last changed. Bump it with real content changes
// so lastmod stays a signal crawlers trust.
const CONTENT_UPDATED = new Date("2026-12-09");

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const pages: MetadataRoute.Sitemap = [
    { url: SITE_URL, lastModified: now, changeFrequency: "daily", priority: 1 },
    { url: `${SITE_URL}/leaderboard`, lastModified: now, changeFrequency: "hourly", priority: 0.9 },
    { url: `${SITE_URL}/start`, lastModified: CONTENT_UPDATED, changeFrequency: "monthly", priority: 0.8 },
    { url: `${SITE_URL}/guides`, lastModified: CONTENT_UPDATED, changeFrequency: "weekly", priority: 0.8 },
    ...GUIDES.map((g) => ({
      url: `${SITE_URL}/guides/${g.slug}`,
      lastModified: new Date(g.updated),
      changeFrequency: "monthly" as const,
      priority: 0.8,
    })),
    { url: `${SITE_URL}/compare`, lastModified: CONTENT_UPDATED, changeFrequency: "monthly", priority: 0.7 },
    { url: `${SITE_URL}/developers`, lastModified: CONTENT_UPDATED, changeFrequency: "monthly", priority: 0.7 },
    { url: `${SITE_URL}/tools`, lastModified: CONTENT_UPDATED, changeFrequency: "monthly", priority: 0.8 },
    ...TOOLS.map((t) => ({
      url: `${SITE_URL}/tools/${t.slug}`,
      lastModified: CONTENT_UPDATED,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
    { url: `${SITE_URL}/feed`, lastModified: now, changeFrequency: "hourly", priority: 0.6 },
    { url: `${SITE_URL}/support`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${SITE_URL}/privacy`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${SITE_URL}/terms`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${SITE_URL}/licenses`, changeFrequency: "yearly", priority: 0.1 },
  ];

  // Public profiles of people who have posted at least once.
  const supabase = createPublicSupabaseClient();
  if (supabase) {
    const { data: burns } = await supabase
      .from("burns")
      .select("user_id, created_at")
      .order("created_at", { ascending: false })
      .limit(5000);
    const latest = new Map<string, string>();
    for (const b of burns ?? []) if (!latest.has(b.user_id)) latest.set(b.user_id, b.created_at);
    if (latest.size) {
      const { data: profiles } = await supabase.from("profiles").select("id, handle").in("id", [...latest.keys()]);
      for (const p of profiles ?? []) {
        pages.push({
          url: `${SITE_URL}/u/${p.handle}`,
          lastModified: new Date(latest.get(p.id)!),
          changeFrequency: "daily",
          priority: 0.5,
        });
      }
    }
  }

  return pages;
}
