import Link from "next/link";
import { DailyWallet } from "./DailyWallet";
import { CopyCommand } from "./CopyCommand";
import { compact, usd, withCommas } from "@/lib/format";
import type { Insights, Share } from "@/lib/insights";

const TOKENS_PER_NOVEL = 120_000; // about 90,000 words at 0.75 words a token

function shortDate(day: string) {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

function pct(share: number, digits = 0) {
  if (share > 0 && share * 100 < 1 / 10 ** digits) return `<${1 / 10 ** digits}%`;
  return `${(share * 100).toFixed(digits)}%`;
}

type Fact = { label: string; value: string; note: string };

/**
 * Someone's synced token stats. Everyone sees the numbers that don't say what a person works on:
 * the last 7 days, the activity calendar, the longest streak and where they rank this month.
 * The owner also sees "Only You": cost, cache share, sessions, busiest weekday, and the model
 * and tool split. Server-rendered; the private part is never rendered for anyone else, so it
 * never reaches their browser.
 */
export function UsageInsights({
  insights,
  name,
  isSelf,
}: {
  insights: Insights | null;
  name: string;
  isSelf: boolean;
}) {
  if (!insights) {
    return (
      <section aria-labelledby="stats-title" className="flex flex-col gap-4">
        <h2 id="stats-title" className="font-display text-2xl font-bold tracking-tight">
          Token Stats
        </h2>
        <div className="flex flex-col items-start gap-4 rounded-[24px] bg-panel-2 p-6 sm:p-8">
          <p className="text-[16px] leading-relaxed text-fog">
            {isSelf
              ? "Sync your computer to see your stats here: your last 7 days, your streak calendar, your favorite models and more."
              : `${name} hasn't synced any token usage yet.`}
          </p>
          {isSelf ? (
            <>
              <CopyCommand command="npx aitokenmaxxing@latest sync" />
              <p className="text-[16px] leading-relaxed text-fog">
                Run it in a terminal to review your last 7 days. It asks before it posts, unless you turned on daily posts. The first time, approve this computer in your browser.{" "}
                <Link href="/start" className="font-semibold text-bone underline underline-offset-4">
                  How syncing works
                </Link>
              </p>
            </>
          ) : null}
        </div>
      </section>
    );
  }

  const i = insights;
  const change = i.weekChange;

  const shared: Fact[] = [
    {
      label: "Longest streak",
      value: `${i.longestStreak} day${i.longestStreak === 1 ? "" : "s"}`,
      note: `${i.activeDays} day${i.activeDays === 1 ? "" : "s"} synced since ${shortDate(i.firstDay)}`,
    },
  ];
  if (i.percentile) {
    shared.push({
      label: "This month",
      value: `Top ${Math.max(1, Math.round((1 - i.percentile.value) * 100))}%`,
      note: `Burned more than ${pct(i.percentile.value)} of ${withCommas(i.percentile.people)} people`,
    });
  }

  return (
    <div className="flex flex-col gap-14">
      {isSelf ? <DailyWallet days={i.wallet} todayKey={i.heat[i.heat.length - 1].day} /> : null}
      <section aria-labelledby="stats-title" className="flex flex-col gap-6">
        <h2 id="stats-title" className="sr-only">
          Token Stats
        </h2>
        <div className="grid gap-8 rounded-[28px] bg-panel-2 p-6 sm:p-8 xl:grid-cols-[minmax(0,240px)_minmax(0,1fr)] xl:items-end">
          <div className="flex flex-col gap-6">
            <div>
              <div className="text-[15px] text-fog">Last 7 days</div>
              <div className="mt-1 font-display text-[48px] font-bold leading-none tracking-[-0.04em] tabular md:text-[56px]">
                {compact(i.last7)}
              </div>
              <div className="mt-2 text-[15px] text-fog">
                {change == null
                  ? "tokens"
                  : change >= 0
                    ? `tokens, up ${pct(change)} on the week before`
                    : `tokens, down ${pct(-change)} on the week before`}
              </div>
            </div>
            <dl className="flex flex-col gap-5">
              {shared.map((f) => (
                <FactBlock key={f.label} f={f} />
              ))}
            </dl>
          </div>
          <ActivityMap heat={i.heat} />
        </div>
      </section>

      {isSelf ? <OnlyYou i={i} /> : null}
    </div>
  );
}

function OnlyYou({ i }: { i: Insights }) {
  const facts: Fact[] = [];
  if (i.totalCost > 0) {
    facts.push({ label: "All time at API prices", value: usd(i.totalCost), note: `${compact(i.totalTokens)} tokens in total` });
  }
  if (i.cacheShare != null) {
    facts.push({
      label: "Served from cache",
      value: pct(i.cacheShare, 1),
      note: `Only ${pct(1 - i.cacheShare, 1)} was fresh input and output`,
    });
  }
  facts.push({
    label: "Fresh tokens",
    value: compact(i.freshTokens),
    note:
      i.freshTokens >= TOKENS_PER_NOVEL
        ? `About ${withCommas(i.freshTokens / TOKENS_PER_NOVEL)} novels' worth of text`
        : "New text the models read and wrote",
  });
  if (i.busiestWeekday) {
    facts.push({
      label: "Busiest day of the week",
      value: i.busiestWeekday.name,
      note:
        i.busiestWeekday.vsAvg > 0.02
          ? `${pct(i.busiestWeekday.vsAvg)} above an average day`
          : `${compact(i.busiestWeekday.avg)} tokens on average`,
    });
  }
  if (i.tokensPerSession) {
    facts.push({ label: "Per session", value: compact(i.tokensPerSession), note: `Across ${withCommas(i.sessions)} sessions` });
  }

  return (
    <section aria-labelledby="private-title" className="flex flex-col gap-8">
      <div>
        <h2 id="private-title" className="font-display text-2xl font-bold tracking-tight">
          Only You
        </h2>
        <p className="mt-1 text-[16px] text-fog">
          Nobody else sees these. Your public profile shows your streak and tokens, not what you use.
        </p>
      </div>

      <dl className="grid gap-x-8 gap-y-7 sm:grid-cols-2 xl:grid-cols-3">
        {facts.map((f) => (
          <FactBlock key={f.label} f={f} />
        ))}
      </dl>

      <div className="grid gap-10 md:grid-cols-2 md:gap-12">
        <ShareBars title={`Models · ${i.modelCount} used`} rows={i.topModels} />
        <ShareBars title="Tools" rows={i.topTools} />
      </div>
    </section>
  );
}

function FactBlock({ f }: { f: Fact }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-[15px] text-fog">{f.label}</dt>
      <dd className="font-display text-[26px] font-bold tracking-tight tabular">{f.value}</dd>
      <dd className="text-[15px] text-fog">{f.note}</dd>
    </div>
  );
}

/** A model or tool by its full name with a bar for its share. No letter tiles: "G" reads as Google. */
function ShareBars({ title, rows }: { title: string; rows: Share[] }) {
  if (rows.length === 0) return null;
  return (
    <div className="flex flex-col gap-4">
      <h3 className="text-[16px] font-semibold text-bone">{title}</h3>
      <ul className="flex flex-col gap-4">
        {rows.map((r) => (
          <li key={r.name} className="flex flex-col gap-2" title={`${r.name}: ${withCommas(r.tokens)} tokens`}>
            <div className="flex items-baseline justify-between gap-3 text-[16px]">
              <span className="truncate text-bone">{r.name}</span>
              <span className="shrink-0 text-[15px] text-fog tabular">
                {compact(r.tokens)} · {pct(r.share)}
              </span>
            </div>
            <div className="h-2 rounded-full bg-panel-2" aria-hidden>
              <div className="h-2 rounded-full bg-bone" style={{ width: `${Math.max(2, r.share * 100)}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

const LEVELS = ["bg-ink", "bg-bone/20", "bg-bone/40", "bg-bone/65", "bg-bone"];

function ActivityMap({ heat }: { heat: { day: string; tokens: number }[] }) {
  const values = heat.map((h) => h.tokens).filter((t) => t > 0).sort((a, b) => a - b);
  const q = (p: number) => values[Math.min(values.length - 1, Math.floor(p * values.length))] ?? 0;
  const cuts = [q(0.25), q(0.5), q(0.75)];
  const level = (t: number) => (t <= 0 ? 0 : t <= cuts[0] ? 1 : t <= cuts[1] ? 2 : t <= cuts[2] ? 3 : 4);
  const weeks = Math.ceil(heat.length / 7);
  const active = values.length;

  return (
    <figure className="flex min-w-0 flex-col gap-3">
      <div
        className="grid grid-flow-col grid-rows-7 gap-[3px] sm:gap-1"
        style={{ gridTemplateColumns: `repeat(${weeks}, minmax(0, 1fr))` }}
        role="img"
        aria-label={`Activity over the last ${weeks} weeks: ${active} day${active === 1 ? "" : "s"} synced`}
      >
        {heat.map((h) => (
          <div
            key={h.day}
            title={`${shortDate(h.day)}: ${h.tokens > 0 ? `${compact(h.tokens)} tokens` : "nothing synced"}`}
            className={`aspect-square rounded-[3px] ${LEVELS[level(h.tokens)]}`}
          />
        ))}
      </div>
      <figcaption className="flex items-center justify-between text-[14px] text-fog">
        <span>Last {weeks} weeks</span>
        <span className="flex items-center gap-1.5" aria-hidden>
          Less
          {LEVELS.map((c) => (
            <span key={c} className={`h-3 w-3 rounded-[3px] ${c}`} />
          ))}
          More
        </span>
      </figcaption>
    </figure>
  );
}
