import Link from "next/link";
import { JsonLd } from "@/components/JsonLd";
import { GUIDES } from "@/lib/guides";
import { breadcrumbJsonLd, pageMeta } from "@/lib/seo";
import { SITE_URL } from "@/lib/site";

export const metadata = pageMeta({
  title: "Guides To AI Coding Token Usage",
  description:
    "What tokenmaxxing means, how to check your Claude Code and Codex token usage, why most tokens are cache reads, and how token cost is worked out.",
  path: "/guides",
});

export default function GuidesPage() {
  return (
    <div className="flex flex-col gap-12">
      <JsonLd
        data={[
          {
            "@context": "https://schema.org",
            "@type": "CollectionPage",
            name: "Guides to AI coding token usage",
            url: `${SITE_URL}/guides`,
            hasPart: GUIDES.map((g) => ({ "@type": "Article", headline: g.title, url: `${SITE_URL}/guides/${g.slug}` })),
          },
          breadcrumbJsonLd([{ name: "Guides", path: "/guides" }]),
        ]}
      />

      <header className="rise flex flex-col gap-4 pt-4">
        <h1 className="font-display text-[40px] font-bold leading-[1.02] tracking-[-0.035em] md:text-[56px]">
          Know Your Tokens
        </h1>
        <p className="text-[17px] leading-relaxed text-fog">
          Straight answers about AI coding token usage: what you burn, where it goes and what it costs.
        </p>
      </header>

      <ul className="flex flex-col gap-2">
        {GUIDES.map((g) => (
          <li key={g.slug}>
            <Link href={`/guides/${g.slug}`} className="flex flex-col gap-1 rounded-card px-4 py-4 transition hover:bg-panel-2">
              <span className="font-display text-[20px] font-bold tracking-tight text-bone">{g.title}</span>
              <span className="text-[16px] leading-relaxed text-fog">{g.description}</span>
            </Link>
          </li>
        ))}
      </ul>

      <section className="flex flex-col items-center gap-5 rounded-[24px] bg-panel-2 px-6 py-12 text-center">
        <h2 className="font-display text-[28px] font-bold tracking-tight md:text-[36px]">See Where You Rank</h2>
        <p className="max-w-md text-[16px] leading-relaxed text-fog">
          Sync your tokens, follow friends and climb the leaderboard.
        </p>
        <Link
          href="/login"
          className="rounded-(--radius-control) bg-bone px-6 py-3 text-[15px] font-bold text-ink transition hover:-translate-y-px hover:opacity-90"
        >
          Start burning
        </Link>
      </section>
    </div>
  );
}
