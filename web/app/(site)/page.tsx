import Link from "next/link";
import { CopyCommand } from "@/components/CopyCommand";
import { CostRibbon } from "@/components/CostRibbon";
import { Faq } from "@/components/Faq";
import { FriendWallets, InvitePicture, StreakPicture } from "@/components/HomeFriends";
import { HomeHero } from "@/components/HomeHero";
import { JsonLd } from "@/components/JsonLd";
import { LiveBoard } from "@/components/LiveBoard";
import { ProductHuntBadge } from "@/components/ProductHuntBadge";
import { SpendBoard } from "@/components/SpendBoard";
import { ToolMarquee } from "@/components/ToolMarquee";
import { faqJsonLd } from "@/lib/faq";
import { compact } from "@/lib/format";
import { weekSnapshot } from "@/lib/insights";
import { APP_ID, ORG_ID } from "@/lib/seo";
import { SITE_URL } from "@/lib/site";
import { TOOLS } from "@/lib/tools";

export const metadata = {
  alternates: { canonical: "/" },
};

const h2 = "font-display text-[36px] font-bold leading-[1.02] tracking-[-0.04em] md:text-[56px] lg:text-[64px]";
const h3 = "font-display text-[24px] font-bold leading-tight tracking-[-0.03em]";
const body = "mt-2 text-balance text-[17px] leading-relaxed text-fog";
const lead = "mx-auto mt-5 max-w-[36rem] text-balance text-[17px] leading-relaxed text-fog md:text-[19px]";

export default async function Home() {
  const snapshot = await weekSnapshot().catch(() => null);

  return (
    <div className="flex flex-col gap-28 pb-8 md:gap-40">
      <JsonLd
        data={[
          faqJsonLd(),
          {
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            "@id": APP_ID,
            name: "aitokenmaxxing",
            url: SITE_URL,
            applicationCategory: "DeveloperApplication",
            operatingSystem: "macOS, Linux, Windows",
            description: `Track and compare AI coding token usage from ${TOOLS.length} tools, including Claude Code, Codex and Gemini CLI.`,
            offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
            isAccessibleForFree: true,
            installUrl: "https://www.npmjs.com/package/aitokenmaxxing",
            downloadUrl: "https://www.npmjs.com/package/aitokenmaxxing",
            softwareRequirements: "Node.js 18 or newer",
            softwareHelp: { "@type": "CreativeWork", url: `${SITE_URL}/start` },
            featureList: [
              `Reads local usage logs from ${TOOLS.length} AI coding tools: ${TOOLS.map((t) => t.name).join(", ")}`,
              "Tokens and cost at API prices for today, the last 7 and 30 days and all time",
              "Split by tool and model, cache share and thinking share",
              "Daily wallet with token totals by model and an image you can share",
              "Daily sync to a public profile, friends feed, streaks and leaderboard",
              "Never sends prompts, code, file names or project names",
            ],
            screenshot: ["wallet", "cost", "friends"].map((shot) => `${SITE_URL}/shots/${shot}.png`),
            publisher: { "@id": ORG_ID },
          },
        ]}
      />

      <div className="flex flex-col items-center gap-8">
        <HomeHero />
        <ProductHuntBadge />
        <div className="bleed flex flex-col items-center gap-3">
          <ToolMarquee />
          <Link href="/tools" className="text-[16px] font-semibold text-fog underline underline-offset-4 transition hover:text-bone">
            See every supported tool
          </Link>
        </div>
      </div>

      {snapshot && snapshot.totalTokens > 0 ? (
        <section aria-labelledby="week-title" className="flex flex-col items-center gap-10 text-center">
          <div>
            <h2 id="week-title" className={h2}>
              This Week On aitokenmaxxing
            </h2>
            <p className={lead}>
              {compact(snapshot.totalTokens)} tokens synced in the last 7 days
              {snapshot.people >= 10 ? ` by ${snapshot.people} people` : ""}.
            </p>
          </div>
          <LiveBoard snapshot={snapshot} />
        </section>
      ) : null}

      <section aria-labelledby="spend-title" className="flex flex-col items-center gap-10 text-center">
        <div>
          <h2 id="spend-title" className={h2}>
            What Would It Cost?
          </h2>
          <p className={lead}>See what each model would cost at API rates, even if you pay a flat monthly fee.</p>
        </div>
        <CostRibbon />
        {snapshot && snapshot.spend.length >= 2 ? <SpendBoard snapshot={snapshot} /> : null}
        <Link href="/start" className="btn btn-soft btn-lg">
          Check your spend
        </Link>
      </section>

      <section aria-labelledby="friends-title" className="flex flex-col items-center gap-10 text-center">
        <div>
          <h2 id="friends-title" className={h2}>
            Who Burned The Most Tokens Today?
          </h2>
          <p className={lead}>See how much your friends used and which models they picked.</p>
        </div>
        <FriendWallets />
        <Link href="/feed" className="btn btn-soft btn-lg">
          Browse the feed
        </Link>
        <div className="mt-10 grid w-full max-w-[1000px] gap-16 text-left md:mt-20 md:grid-cols-2 md:gap-20">
          <div className="flex flex-col gap-7">
            <StreakPicture />
            <div>
              <h3 className={h3}>Keep Your Streak</h3>
              <p className={body}>Sync every day. Nudge a friend who hasn’t yet.</p>
            </div>
          </div>
          <div className="flex flex-col gap-7">
            <InvitePicture />
            <div>
              <h3 className={h3}>Bring Your Team</h3>
              <p className={body}>Challenge a friend with your link, or start a leaderboard at work.</p>
            </div>
          </div>
        </div>
      </section>

      <section aria-labelledby="faq-title" className="mx-auto flex w-full max-w-3xl flex-col items-center gap-10">
        <h2 id="faq-title" className={`${h2} text-center`}>
          Questions
        </h2>
        <Faq />
      </section>

      <section
        aria-labelledby="track-title"
        className="bleed flex flex-col items-center gap-7 rounded-[36px] bg-panel-2 px-5 py-20 text-center md:py-32"
      >
        <h2 id="track-title" className={`${h2} max-w-[16ch]`}>
          Get Your Daily Wallet
        </h2>
        <p className="max-w-[30rem] text-balance text-[17px] leading-relaxed text-fog">
          It asks before it posts, unless you turn on daily posts. Your prompts, code and project names stay on your computer.
        </p>
        <CopyCommand onPanel />
        <Link href="/login" className="btn btn-primary btn-lg">
          Start burning
        </Link>
      </section>
    </div>
  );
}
