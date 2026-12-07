import Link from "next/link";
import { CopyCommand } from "@/components/CopyCommand";
import { Faq } from "@/components/Faq";
import { HomeHero } from "@/components/HomeHero";
import { JsonLd } from "@/components/JsonLd";
import { LiveBoard } from "@/components/LiveBoard";
import { ProductHuntBadge } from "@/components/ProductHuntBadge";
import { ToolMarquee } from "@/components/ToolMarquee";
import { faqJsonLd } from "@/lib/faq";
import { compact } from "@/lib/format";
import { weekSnapshot } from "@/lib/insights";
import { SITE_URL } from "@/lib/site";
import { TOOLS } from "@/lib/tools";

export const metadata = {
  alternates: { canonical: "/" },
};

const h2 = "font-display text-[34px] font-bold leading-[1.05] tracking-[-0.03em] md:text-[52px]";
const lead = "mx-auto mt-4 max-w-[36rem] text-[17px] leading-relaxed text-fog";

const friends = [
  { title: "A feed of your friends", body: "Follow people and their daily burn shows up in your feed, with the tools and models behind it." },
  { title: "Nudges and streaks", body: "Sync every day to keep your streak. Nudge a friend who hasn't synced yet today." },
  { title: "Invite links and teams", body: "Your invite link makes you friends the moment someone joins. Make a team page to rank your whole company." },
];

export default async function Home() {
  const snapshot = await weekSnapshot().catch(() => null);

  return (
    <div className="flex flex-col gap-28 pb-8 md:gap-36">
      <JsonLd
        data={[
          faqJsonLd(),
          {
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            name: "aitokenmaxxing",
            url: SITE_URL,
            applicationCategory: "DeveloperApplication",
            operatingSystem: "macOS, Linux, Windows",
            description: `Track and compare AI coding token usage from ${TOOLS.length} tools, including Claude Code, Codex and Gemini CLI.`,
            offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
            installUrl: "https://www.npmjs.com/package/aitokenmaxxing",
          },
        ]}
      />

      <div className="flex flex-col items-center gap-10">
        <HomeHero />
        <ProductHuntBadge />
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

      <section aria-labelledby="tools-title" className="flex flex-col items-center gap-10 text-center">
        <div>
          <p className="font-display text-[72px] font-bold leading-none tracking-[-0.05em] md:text-[104px]" aria-hidden>
            {TOOLS.length}
          </p>
          <h2 id="tools-title" className={`${h2} mt-2`}>
            Track Every Tool
          </h2>
          <p className={lead}>
            {TOOLS.length} AI coding tools and every model they run, read from the logs they already keep on your
            computer.
          </p>
        </div>
        <div className="bleed">
          <ToolMarquee />
        </div>
        <Link href="/tools" className="text-[15px] font-semibold text-bone underline underline-offset-4">
          See every supported tool
        </Link>
      </section>

      <section aria-labelledby="friends-title" className="bleed grid items-start gap-10 md:grid-cols-[1.1fr_1fr] md:gap-16">
        <div className="text-center md:text-left">
          <h2 id="friends-title" className={h2}>
            Burn Together
          </h2>
          <p className="mt-4 max-w-[30rem] text-[17px] leading-relaxed text-fog max-md:mx-auto">
            Tokens are more fun with people to beat. Follow friends, see what they&apos;re building with, and keep each
            other going.
          </p>
          <div className="mt-7 flex justify-center md:justify-start">
            <Link
              href="/feed"
              className="rounded-(--radius-control) border border-line px-6 py-3 text-[15px] font-semibold text-fog transition hover:-translate-y-px hover:border-smoke hover:text-bone"
            >
              Browse the feed
            </Link>
          </div>
        </div>
        <dl className="flex flex-col gap-7">
          {friends.map((f) => (
            <div key={f.title} className="flex flex-col gap-1.5">
              <dt className="font-display text-xl font-bold tracking-tight">{f.title}</dt>
              <dd className="text-[16px] leading-relaxed text-fog">{f.body}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="faq-title" className="mx-auto flex w-full max-w-2xl flex-col items-center gap-10">
        <h2 id="faq-title" className={`${h2} text-center`}>
          Questions
        </h2>
        <Faq />
      </section>

      <section
        aria-labelledby="track-title"
        className="bleed flex flex-col items-center gap-7 rounded-[28px] bg-panel-2 px-5 py-16 text-center md:py-24"
      >
        <h2 id="track-title" className={`${h2} max-w-[16ch]`}>
          Track Every AI Token You Burn
        </h2>
        <p className="max-w-[32rem] text-[17px] leading-relaxed text-fog">
          One command shows your usage, then posts daily totals to your profile. Never your prompts, code or project
          names.
        </p>
        <CopyCommand onPanel />
        <Link
          href="/login"
          className="rounded-(--radius-control) bg-bone px-6 py-3 text-[15px] font-bold text-ink transition hover:-translate-y-px hover:opacity-90 active:scale-[0.98]"
        >
          Start burning
        </Link>
      </section>
    </div>
  );
}
