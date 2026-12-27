import Link from "next/link";
import { CopyCommand } from "@/components/CopyCommand";
import { Faq } from "@/components/Faq";
import { JsonLd } from "@/components/JsonLd";
import { breadcrumbJsonLd, faqPageJsonLd, pageMeta } from "@/lib/seo";
import { SITE_URL } from "@/lib/site";
import { TOOLS } from "@/lib/tools";

// Facts about other projects come from their own READMEs. Re-check them before editing this page,
// and move CHECKED when you do.
const CHECKED = "December 9, 2026";

export const metadata = pageMeta({
  title: "aitokenmaxxing vs tokscale, ccusage and TokenTracker",
  description:
    "How the AI coding token trackers compare: which tools each reads, leaderboards, friends and team boards, agent setup and what gets uploaded.",
  path: "/compare",
});

type Row = { label: string; ours: string; ccusage: string; tokscale: string; tokentracker: string };

const ROWS: Row[] = [
  {
    label: "Best for",
    ours: "Comparing with friends and your team, and keeping a streak",
    ccusage: "Detailed local cost reports",
    tokscale: "The widest tool coverage and a terminal dashboard",
    tokentracker: "A desktop dashboard, widgets and achievements",
  },
  {
    label: "Coding tools it reads",
    ours: `${TOOLS.length}`,
    ccusage: "20",
    tokscale: "60+",
    tokentracker: "48",
  },
  {
    label: "Start with",
    ours: "npx aitokenmaxxing",
    ccusage: "npx ccusage@latest",
    tokscale: "npx tokscale@latest",
    tokentracker: "npx tokentracker-cli",
  },
  {
    label: "Leaderboard",
    ours: "Yes, for signed-in members, by day, week, month and all time",
    ccusage: "Not listed",
    tokscale: "Yes, with a GitHub sign-in",
    tokentracker: "Optional, with a sign-in",
  },
  {
    label: "Follow friends and a feed",
    ours: "Yes",
    ccusage: "Not listed",
    tokscale: "Not listed",
    tokentracker: "Not listed",
  },
  {
    label: "Friend invites and team boards",
    ours: "Yes",
    ccusage: "Not listed",
    tokscale: "Not listed",
    tokentracker: "Not listed",
  },
  {
    label: "Your agent can set it up",
    ours: "Yes, an Agent Skill and an MCP server",
    ccusage: "Not listed",
    tokscale: "Not listed",
    tokentracker: "Not listed",
  },
  {
    label: "What gets uploaded",
    ours: "Only if you sync: daily totals per tool and model, never prompts or code",
    ccusage: "Nothing, it's local only",
    tokscale: "Only if you submit: usage totals for the leaderboard",
    tokentracker: "Only if you opt in: token counts, timestamps and model names",
  },
];

const SOURCES = [
  { label: "ccusage on GitHub", href: "https://github.com/ryoppippi/ccusage" },
  { label: "tokscale on GitHub", href: "https://github.com/junhoyeo/tokscale" },
  { label: "TokenTracker on GitHub", href: "https://github.com/mm7894215/TokenTracker" },
];

const FAQ = [
  {
    q: "Which AI token tracker is best?",
    a: "It depends on what you want from it. For local cost reports, ccusage is the most established. For the most tools and a terminal dashboard, tokscale reads more than 60. For a desktop app with widgets, try TokenTracker. To compare with friends and your team, keep a daily streak and let your coding agent do the setup, use aitokenmaxxing.",
  },
  {
    q: "Can I use more than one?",
    a: "Yes. They all read the same local logs and none of them changes those logs, so you can run aitokenmaxxing next to ccusage, tokscale or TokenTracker.",
  },
  {
    q: "Why do the totals differ between trackers?",
    a: "Each one decides how to count calls that tools write to their logs more than once, which tools to read and which price list to use. aitokenmaxxing counts each API call once and prices it with LiteLLM's public list. The guide on how tokens and cost are counted has the details.",
  },
  {
    q: "What does \"Not listed\" mean?",
    a: `That we didn't find the feature in the project's README when we checked on ${CHECKED}. It may exist elsewhere or arrive later. If something here is wrong, email us and we'll fix it.`,
  },
];

const th = "px-3 py-3 text-left text-[16px] font-semibold text-bone md:px-4";
const td = "px-3 py-3 align-top text-[16px] leading-relaxed text-fog md:px-4";

export default function ComparePage() {
  return (
    <div className="reading flex flex-col gap-16">
      <JsonLd
        data={[
          {
            "@context": "https://schema.org",
            "@type": "Article",
            headline: "aitokenmaxxing vs tokscale, ccusage and TokenTracker",
            url: `${SITE_URL}/compare`,
            dateModified: "2026-12-09",
            about: { "@id": `${SITE_URL}/#software` },
          },
          breadcrumbJsonLd([{ name: "Compare", path: "/compare" }]),
          faqPageJsonLd(FAQ, "/compare"),
        ]}
      />

      <header className="rise flex flex-col gap-4 pt-4">
        <h1 className="font-display text-[40px] font-bold leading-[1.02] tracking-[-0.035em] md:text-[56px]">
          How The Token Trackers Compare
        </h1>
        <p className="text-[17px] leading-relaxed text-fog">
          All four read the usage logs your AI coding tools keep on your computer. ccusage is built for local cost
          reports, tokscale reads the most tools, and TokenTracker lives on your desktop. aitokenmaxxing is the social
          one: follow friends, run a board for your team, keep a streak, and let your coding agent set it up.
        </p>
      </header>

      <section className="flex flex-col gap-4">
        <h2 className="font-display text-2xl font-bold tracking-tight">Side By Side</h2>
        <div className="-mx-5 overflow-x-auto px-5 lg:-mx-28 lg:px-0">
          <table className="w-full min-w-[680px] border-collapse overflow-hidden lg:min-w-0 rounded-card bg-panel-2">
            <thead>
              <tr className="border-b border-line">
                <th className={th} scope="col">
                  <span className="sr-only">Feature</span>
                </th>
                <th className={th} scope="col">aitokenmaxxing</th>
                <th className={th} scope="col">ccusage</th>
                <th className={th} scope="col">tokscale</th>
                <th className={th} scope="col">TokenTracker</th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map((r) => (
                <tr key={r.label} className="border-b border-line last:border-0">
                  <th className={th} scope="row">
                    {r.label}
                  </th>
                  <td className={`${td} text-bone`}>{r.ours}</td>
                  <td className={td}>{r.ccusage}</td>
                  <td className={td}>{r.tokscale}</td>
                  <td className={td}>{r.tokentracker}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-[15px] leading-relaxed text-dim">
          Checked against each project&apos;s README on {CHECKED}:{" "}
          {SOURCES.map((s, i) => (
            <span key={s.href}>
              <a href={s.href} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
                {s.label}
              </a>
              {i < SOURCES.length - 1 ? ", " : "."}
            </span>
          ))}
        </p>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="font-display text-2xl font-bold tracking-tight">When To Pick aitokenmaxxing</h2>
        <p className="text-[16px] leading-relaxed text-fog">
          Pick it when the point is the people. Your profile shows a post for each day you burn tokens, friends can
          follow you, a team gets its own board, and a streak counts the days in a row you sync. Your coding agent can
          set it up from one line, and nothing is uploaded until you sync.
        </p>
        <CopyCommand command="npx aitokenmaxxing@latest" />
        <p className="text-[16px] leading-relaxed text-fog">
          See <Link href="/tools" className="text-bone underline underline-offset-4">every tool it reads</Link>,{" "}
          <Link href="/guides/how-tokens-and-cost-are-counted" className="text-bone underline underline-offset-4">
            how it counts
          </Link>{" "}
          and <Link href="/developers" className="text-bone underline underline-offset-4">the agent setup</Link>.
        </p>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="font-display text-2xl font-bold tracking-tight">Questions</h2>
        <Faq items={FAQ} />
      </section>
    </div>
  );
}
