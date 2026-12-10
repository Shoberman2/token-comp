import Link from "next/link";
import { CopyCommand } from "@/components/CopyCommand";
import { Faq } from "@/components/Faq";
import { JsonLd } from "@/components/JsonLd";
import { breadcrumbJsonLd, faqPageJsonLd, pageMeta } from "@/lib/seo";
import { SITE_URL } from "@/lib/site";
import { TOOLS } from "@/lib/tools";

export const metadata = pageMeta({
  title: "For Developers: Agent Skill, JSON And Public API",
  socialTitle: "Let Your Agent Count Your Tokens · aitokenmaxxing",
  description:
    "Let Claude Code, Codex or any coding agent track your AI token usage: one line to paste, an Agent Skill to install, JSON output and a public leaderboard API.",
  path: "/developers",
});

const PROMPT = `Read ${SITE_URL}/skill.md and follow it to show me my AI token usage.`;

const JSON_FIELDS = [
  ["today, last7Days, last30Days", "tokens, input, output, cacheRead, cacheWrite, reasoning, cost and calls, plus tokens by tool and by model"],
  ["allTime", "the same totals and since, the date of the oldest log"],
  ["daily", "the same totals for each day"],
  ["streak, bestDay, bestSession", "your records"],
  ["peakHour, nightShare, weekendShare", "when you burn"],
  ["sessions, projects, subagentShare", "how the work splits up"],
  ["codexLimits", "your 5-hour and weekly Codex windows, or null"],
];

const API = [
  { path: "/api/leaderboard?range=week", about: "The top 100 for day, week, month or all time: rank, handle, totalTokens, posts, streak, model and lastBurnAt." },
  { path: "/api/profile?handle=HANDLE", about: "One public profile: totals, streak, best day, rank and recent burns." },
  { path: "/api/stats", about: "Tokens burned, posts and burners across the whole site." },
];

const FILES = [
  { path: "/skill.md", about: "What an agent reads to check your usage and, if you say yes, sync it." },
  { path: "/heartbeat.md", about: "A once-a-day routine for agents that run on a schedule." },
  { path: "/skill.json", about: "The skill's version, so agents know when to read it again." },
  { path: "/llms.txt", about: "A short map of the site for AI assistants." },
  { path: "/llms-full.txt", about: "Every guide, tool page and answer in one plain text file." },
];

const FAQ = [
  {
    q: "Will my agent post my usage without asking?",
    a: "No. The skill tells agents to ask you before the first sync, because syncing makes your daily totals public, and to drop it if you say no. Connecting a computer also needs you to approve it in your browser, so an agent can't sign you up on its own.",
  },
  {
    q: "Which agents can use the skill?",
    a: `Any agent that can read a web page and run a command in a terminal, including Claude Code, Codex, Gemini CLI, OpenCode and OpenClaw. The command itself reads the logs of ${TOOLS.length} coding tools.`,
  },
  {
    q: "Do I need an API key?",
    a: "No. The command runs with npx and needs no key, and the public API is read-only and open. Syncing uses a token that's saved on your computer after you approve it in the browser.",
  },
  {
    q: "What does the agent send when it syncs?",
    a: "For each day: tokens per tool, the top models with their tokens and estimated cost, the cache share, the number of sessions and the time of the last activity. Never prompts, code, file names or project names.",
  },
];

const h2 = "font-display text-2xl font-bold tracking-tight";
const body = "text-[16px] leading-relaxed text-fog";
const code = "font-mono text-[15px] text-bone";

export default function DevelopersPage() {
  return (
    <div className="flex flex-col gap-16">
      <JsonLd
        data={[
          {
            "@context": "https://schema.org",
            "@type": "TechArticle",
            headline: "aitokenmaxxing for developers and AI agents",
            url: `${SITE_URL}/developers`,
            about: { "@id": `${SITE_URL}/#software` },
          },
          breadcrumbJsonLd([{ name: "For developers", path: "/developers" }]),
          faqPageJsonLd(FAQ, "/developers"),
        ]}
      />

      <header className="rise flex flex-col gap-4 pt-4">
        <h1 className="font-display text-[40px] font-bold leading-[1.02] tracking-[-0.035em] md:text-[56px]">
          Let Your Agent Count Your Tokens
        </h1>
        <p className="text-[17px] leading-relaxed text-fog">
          Your coding agent can set aitokenmaxxing up for you. It reads your usage, tells you what you burned and what
          it would cost, and asks before it posts anything.
        </p>
      </header>

      <section className="flex flex-col gap-4">
        <h2 className={h2}>Tell Your Agent</h2>
        <p className={body}>Paste this into Claude Code, Codex, OpenClaw or any agent that can run commands:</p>
        <CopyCommand command={PROMPT} prompt />
      </section>

      <section className="flex flex-col gap-4">
        <h2 className={h2}>Install The Skill</h2>
        <p className={body}>
          Install it once and your agent knows what to do whenever you ask about your tokens. It works with any agent
          that supports Agent Skills:
        </p>
        <CopyCommand command="npx skills add Shoberman2/token-comp --skill aitokenmaxxing" wrap />
        <p className={body}>Or add it to Claude Code as a plugin:</p>
        <CopyCommand command="claude plugin install aitokenmaxxing --marketplace Shoberman2/token-comp" wrap />
      </section>

      <section className="flex flex-col gap-4">
        <h2 className={h2}>Add It As A Tool</h2>
        <p className={body}>
          Run it as an MCP server and your agent gets six tools: <code className={code}>get_token_usage</code>,{" "}
          <code className={code}>get_leaderboard</code>, <code className={code}>connect_start</code>,{" "}
          <code className={code}>connect_finish</code>, <code className={code}>sync_token_usage</code> and{" "}
          <code className={code}>set_posting_rule</code>. Before posting, the agent asks you: post this time, post every
          day without asking, or not now.
        </p>
        <CopyCommand command="claude mcp add aitokenmaxxing -- npx -y aitokenmaxxing mcp" wrap />
        <p className={body}>
          In any other MCP client, the command is <code className={code}>npx -y aitokenmaxxing mcp</code>.
        </p>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className={h2}>Connect From An Agent</h2>
        <p className={body}>
          <code className={code}>npx aitokenmaxxing login --start</code> prints a link and exits. You open it, approve
          the computer and paste the code it shows back to your agent, which finishes with{" "}
          <code className={code}>login --finish</code>. Nothing waits in between, so it works over SSH and in
          containers too. Then <code className={code}>npx aitokenmaxxing sync --json</code> posts your days and returns
          your profile link.
        </p>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className={h2}>Use The JSON</h2>
        <p className={body}>
          Add <code className={code}>--json</code> and the command prints everything as one JSON object instead of the
          colorful report. Nothing leaves your computer.
        </p>
        <CopyCommand command="npx aitokenmaxxing --json" />
        <dl className="flex flex-col gap-3">
          {JSON_FIELDS.map(([name, about]) => (
            <div key={name}>
              <dt className={code}>{name}</dt>
              <dd className={body}>{about}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className={h2}>Read The Public API</h2>
        <p className={body}>Read-only JSON with no key. Please don&apos;t poll faster than every few minutes.</p>
        <dl className="flex flex-col gap-3">
          {API.map((a) => (
            <div key={a.path}>
              <dt className={`${code} break-all`}>GET {a.path}</dt>
              <dd className={body}>{a.about}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className={h2}>Files For Agents</h2>
        <dl className="flex flex-col gap-3">
          {FILES.map((f) => (
            <div key={f.path}>
              <dt>
                <a href={f.path} className={`${code} underline underline-offset-4`}>
                  {f.path}
                </a>
              </dt>
              <dd className={body}>{f.about}</dd>
            </div>
          ))}
        </dl>
        <p className={body}>
          The code for the command, the skill and this website is{" "}
          <a
            href="https://github.com/Shoberman2/token-comp"
            target="_blank"
            rel="noopener noreferrer"
            className="text-bone underline underline-offset-4"
          >
            on GitHub
          </a>
          .
        </p>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className={h2}>Questions</h2>
        <Faq items={FAQ} />
      </section>

      <section className="flex flex-col items-center gap-5 rounded-[24px] bg-panel-2 px-6 py-12 text-center">
        <h2 className="font-display text-[28px] font-bold tracking-tight md:text-[36px]">Rather Do It Yourself?</h2>
        <p className="max-w-md text-[16px] leading-relaxed text-fog">
          One command shows your usage and a second one posts it to your profile.
        </p>
        <Link
          href="/start"
          className="rounded-(--radius-control) bg-bone px-6 py-3 text-[15px] font-bold text-ink transition hover:-translate-y-px hover:opacity-90"
        >
          Get started
        </Link>
      </section>
    </div>
  );
}
