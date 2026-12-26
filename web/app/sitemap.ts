import type { MetadataRoute } from "next";
import { createPublicSupabaseClient } from "@/lib/supabase/server";
import { GUIDES } from "@/lib/guides";
import { everyRow } from "@/lib/insights";
import { newestBoard, weekEnd, weekStart, weeksBefore } from "@/lib/price-board";
import { SITE_URL } from "@/lib/site";
import { TOOLS } from "@/lib/tools";

export const revalidate = 3600;

// When the tool pages and getting-started copy last changed. Bump it with real content changes
// so lastmod stays a signal crawlers trust.
const CONTENT_UPDATED = new Date("2026-12-09");

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  // Only weeks the board has moved past, so a page nobody can open yet is never listed.
  const week = await newestBoard().then((board) => board.week, () => null);
  const pages: MetadataRoute.Sitemap = [
    { url: SITE_URL, lastModified: now, changeFrequency: "daily", priority: 1 },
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
    { url: `${SITE_URL}/prices`, lastModified: week ? weekStart(week) : undefined, changeFrequency: "daily", priority: 0.8 },
    ...(week ? weeksBefore(week) : []).map((w) => ({
      url: `${SITE_URL}/prices/${w}`,
      lastModified: weekEnd(w),
      changeFrequency: "never" as const,
      priority: 0.6,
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
    // A site map holds 50,000 addresses.
    const people = await everyRow(
      (after) => supabase.rpc("leaderboard", { p_limit: 49_000 }).gt("rank", after).order("rank"),
      (p) => String(p.rank),
      "0",
    ).catch(() => []); // the other pages are still worth listing
    for (const p of people) {
      pages.push({
        url: `${SITE_URL}/u/${p.handle}`,
        lastModified: new Date(p.last_burn_at),
        changeFrequency: "daily",
        priority: 0.5,
      });
    }
  }

  return pages;
}
