import Link from "next/link";
import { JsonLd } from "@/components/JsonLd";
import { Leaderboard } from "@/components/Leaderboard";
import { StatsStrip } from "@/components/StatsStrip";
import { PageHeader } from "@/components/PageHeader";
import { compact } from "@/lib/format";
import { weekSnapshot } from "@/lib/insights";
import { breadcrumbJsonLd, pageMeta } from "@/lib/seo";
import { SITE_URL } from "@/lib/site";
import { TOOLS } from "@/lib/tools";

export const metadata = pageMeta({
  title: "AI Token Leaderboard",
  description: "See who burns the most AI coding tokens today, this week, this month and all time, synced from Claude Code, Codex, Gemini CLI and more.",
  path: "/leaderboard",
});

export default async function LeaderboardPage() {
  // The board itself loads in the browser. This week's summary is rendered on the server so
  // search engines and AI assistants, which mostly don't run scripts, can read who leads.
  const week = await weekSnapshot().catch(() => null);
  // Name leaders only once a few people sync, as the home page does.
  const leaders = week && week.people >= 3 ? week.leaders.slice(0, 10) : [];
  const top = leaders[0];

  return (
    <div className="flex flex-col gap-6">
      <JsonLd
        data={[
          breadcrumbJsonLd([{ name: "Leaderboard", path: "/leaderboard" }]),
          ...(leaders.length
            ? [
                {
                  "@context": "https://schema.org",
                  "@type": "ItemList",
                  name: "Most AI coding tokens synced in the last 7 days",
                  url: `${SITE_URL}/leaderboard`,
                  numberOfItems: leaders.length,
                  itemListElement: leaders.map((l, i) => ({
                    "@type": "ListItem",
                    position: i + 1,
                    name: `${l.displayName} (@${l.handle}): ${compact(l.tokens)} tokens`,
                    url: `${SITE_URL}/u/${l.handle}`,
                  })),
                },
              ]
            : []),
        ]}
      />
      <PageHeader title="Leaderboard" sub="Ranked by synced tokens" />
      <p className="text-[16px] leading-relaxed text-fog">
        People ranked by the AI coding tokens they sync from Claude Code, Codex, Gemini CLI and {TOOLS.length - 3} more
        tools with <code className="font-mono text-bone">npx aitokenmaxxing sync</code>.
        {week && week.totalTokens > 0 ? (
          <>
            {" "}
            In the last 7 days, {compact(week.totalTokens)} tokens were synced
            {week.people >= 10 ? ` by ${week.people} people` : ""}
            {top ? (
              <>
                , and{" "}
                <Link href={`/u/${top.handle}`} className="text-bone underline underline-offset-4">
                  @{top.handle}
                </Link>{" "}
                leads with {compact(top.tokens)}
              </>
            ) : null}
            .
          </>
        ) : null}
      </p>
      <StatsStrip />
      <Leaderboard />
    </div>
  );
}
