import Link from "next/link";
import { CopyCommand } from "@/components/CopyCommand";
import { JsonLd } from "@/components/JsonLd";
import { pageMeta } from "@/lib/seo";
import { SITE_URL } from "@/lib/site";
import { TOOLS } from "@/lib/tools";

export const metadata = pageMeta({
  title: "Sync Your AI Token Usage",
  description:
    `Track Claude Code, Codex, Gemini CLI and ${TOOLS.length - 3} more AI coding tools with one command: npx aitokenmaxxing@latest sync. See what's sent and how to keep your streak.`,
  path: "/start",
});

const sections = [
  {
    title: "See Your Usage First",
    command: "npx aitokenmaxxing@latest",
    body: "Your tokens and cost at API prices for today, the week, the month and all time, split by tool and model, with your cache share, busiest hour and hungriest project. Usage stays local. The CLI may download public prices from GitHub.",
  },
  {
    title: "Post It To Your Profile",
    command: "npx aitokenmaxxing@latest sync",
    body: "Review your last 7 days, then post once, post every day or skip. If daily posts are on, it posts right away. If this computer isn't connected yet, approve it in your browser. Each day updates in place.",
  },
];

export default function StartPage() {
  return (
    <div className="reading flex flex-col gap-16">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "HowTo",
          name: "Track your AI coding token usage with aitokenmaxxing",
          url: `${SITE_URL}/start`,
          step: sections.map((s) => ({ "@type": "HowToStep", name: s.title, text: `Run ${s.command}. ${s.body}` })),
        }}
      />

      <header className="below-account rise flex flex-col items-center gap-5 py-6 text-center md:py-10">
        <h1 className="text-balance font-display text-[clamp(2.75rem,9vw,4.5rem)] font-semibold leading-none tracking-[-0.055em]">
          Sync Your AI Tokens
        </h1>
        <p className="max-w-lg text-balance text-lg leading-relaxed text-fog">
          One command reads your coding tools’ usage logs and asks before posting unless you enable daily posts.
        </p>
        <Link href="/connect" className="btn btn-primary btn-lg mt-2">
          Connect your computer
        </Link>
        <p className="text-balance text-fog">Requires Node.js 18 or newer on macOS, Linux or Windows.</p>
      </header>

      {sections.map((s) => (
        <section key={s.title} className="flex flex-col gap-4">
          <h2 className="font-display text-2xl font-bold tracking-tight">{s.title}</h2>
          <CopyCommand command={s.command} />
          <p className="text-[16px] leading-relaxed text-fog">{s.body}</p>
        </section>
      ))}

      <section className="flex flex-col gap-4">
        <h2 className="font-display text-2xl font-bold tracking-tight">Choose when to post</h2>
        <p className="text-[17px] leading-relaxed text-fog">
          Sync asks each time by default. On a connected Mac, you can also get a reminder at 9 PM.
          Press Post once or skip the day.
        </p>
        <CopyCommand command="npx aitokenmaxxing@latest posting remind" />
        <details>
          <summary className="cursor-pointer font-semibold">Automatic posting and other settings</summary>
          <div className="mt-4 flex flex-col gap-4 text-fog">
            <p>Daily makes your usage public without asking. On Mac it runs at 9 PM and includes late activity from the day before. Linux and Windows need a daily agent or scheduled sync.</p>
            <CopyCommand command="npx aitokenmaxxing@latest posting daily" />
            <p>Turn off automatic posts and reminders on this computer.</p>
            <CopyCommand command="npx aitokenmaxxing@latest posting ask" />
            <p>Check your current rule and schedule.</p>
            <CopyCommand command="npx aitokenmaxxing@latest posting" />
          </div>
        </details>
        <Link href="/profile" className="w-fit font-semibold underline underline-offset-4">View your token wallet</Link>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="font-display text-2xl font-bold tracking-tight">Keep Your Streak</h2>
        <p className="text-[16px] leading-relaxed text-fog">
          Sync once a day to keep your streak going. Use more than one computer? Connect each one and their days add
          up into one burn. Add <code className="font-mono text-bone">--days 31</code> to sync a whole month, or{" "}
          <code className="font-mono text-bone">login --code</code> to connect a computer without a browser.
        </p>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="font-display text-2xl font-bold tracking-tight">What Gets Sent</h2>
        <p className="text-[16px] leading-relaxed text-fog">
          For each day: total tokens per tool, the top models with their tokens and estimated cost, the cache share,
          the number of sessions and the time of the last activity. Never prompts, code, file names or project names.
          Databases are opened read-only, so nothing your tools keep is changed.
        </p>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="font-display text-2xl font-bold tracking-tight">Supported Tools</h2>
        <p className="text-[16px] leading-relaxed text-fog">
          {TOOLS.map((t, i) => (
            <span key={t.slug}>
              <Link href={`/tools/${t.slug}`} className="text-bone underline underline-offset-4">
                {t.name}
              </Link>
              {i < TOOLS.length - 2 ? ", " : i === TOOLS.length - 2 ? " and " : "."}
            </span>
          ))}
        </p>
      </section>

      <section className="flex flex-col items-center gap-5 rounded-[24px] bg-panel-2 px-6 py-12 text-center">
        <h2 className="font-display text-[28px] font-bold tracking-tight md:text-[36px]">No Account Yet?</h2>
        <p className="max-w-md text-[16px] leading-relaxed text-fog">
          Create one in seconds with GitHub or email, then paste one command to connect your computer.
        </p>
        <Link
          href="/login"
          className="btn btn-primary btn-lg"
        >
          Start burning
        </Link>
      </section>
    </div>
  );
}
