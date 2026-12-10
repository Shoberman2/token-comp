import Link from "next/link";
import { CopyCommand } from "./CopyCommand";
import { ModelLogo } from "./ModelLogo";
import { ToolTile } from "./ToolLogo";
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

/**
 * Someone's synced token stats: this week, an 18-week activity map, the insights only synced
 * data can give (cache share, fresh tokens, busiest weekday, tokens per session), and the model
 * and tool split. Server-rendered so it shows up in search results for public profiles.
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
      <section aria-labelledby="stats-title" className="flex flex-col gap-3">
        <h2 id="stats-title" className="font-display text-xl font-bold tracking-tight">Token Stats</h2>
        <div className="glass flex flex-col items-start gap-3 rounded-card p-5">
          <p className="text-[15px] leading-relaxed text-fog">
            {isSelf
              ? "Sync your computer to see your stats here: cache share, busiest day of the week, your favorite models and more."
              : `${name} hasn't synced any token usage yet.`}
          </p>
          {isSelf ? (
            <>
              <CopyCommand command="npx aitokenmaxxing sync" />
              <p className="text-[15px] leading-relaxed text-fog">
                Run it in a terminal. A browser page opens to approve this computer, then your last 7 days post here.{" "}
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
  const facts: { label: string; value: string; note: string }[] = [];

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
  facts.push({ label: "Biggest day", value: compact(i.bestDay.tokens), note: shortDate(i.bestDay.day) });
  if (i.tokensPerSession) {
    facts.push({
      label: "Per session",
      value: compact(i.tokensPerSession),
      note: `Across ${withCommas(i.sessions)} sessions`,
    });
  }
  facts.push({
    label: "Longest streak",
    value: `${i.longestStreak} day${i.longestStreak === 1 ? "" : "s"}`,
    note: `${i.activeDays} day${i.activeDays === 1 ? "" : "s"} synced since ${shortDate(i.firstDay)}`,
  });
  if (i.percentile) {
    facts.push({
      label: "This month",
      value: `Top ${Math.max(1, Math.round((1 - i.percentile.value) * 100))}%`,
      note: `Burned more than ${pct(i.percentile.value)} of ${withCommas(i.percentile.people)} people`,
    });
  }

  return (
    <section aria-labelledby="stats-title" className="flex flex-col gap-5">
      <h2 id="stats-title" className="font-display text-xl font-bold tracking-tight">Token Stats</h2>

      <div className="glass flex flex-col gap-6 rounded-card p-5 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
          <div>
            <div className="text-sm text-fog">Last 7 days</div>
            <div className="font-display text-[40px] font-bold leading-none tracking-tight tabular">
              {compact(i.last7)}
            </div>
            <div className="mt-1.5 text-sm text-fog">
              {change == null
                ? "tokens"
                : change >= 0
                  ? `tokens, up ${pct(change)} on the week before`
                  : `tokens, down ${pct(-change)} on the week before`}
            </div>
          </div>
          {i.totalCost > 0 ? (
            <div className="sm:text-right">
              <div className="text-sm text-fog">All time at API prices</div>
              <div className="font-display text-2xl font-bold tabular">{usd(i.totalCost)}</div>
              <div className="mt-0.5 text-sm text-fog">{compact(i.totalTokens)} tokens in total</div>
            </div>
          ) : null}
        </div>

        <ActivityMap heat={i.heat} />
      </div>

      <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
        {facts.map((f) => (
          <div key={f.label} className="flex flex-col gap-0.5">
            <dt className="text-sm text-fog">{f.label}</dt>
            <dd className="font-display text-2xl font-bold tracking-tight tabular">{f.value}</dd>
            <dd className="text-sm text-fog">{f.note}</dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-6 sm:grid-cols-2">
        <ShareBars title={`Models · ${i.modelCount} used`} rows={i.topModels} kind="model" />
        <ShareBars title="Tools" rows={i.topTools} kind="tool" />
      </div>
    </section>
  );
}

function ShareBars({ title, rows, kind }: { title: string; rows: Share[]; kind: "model" | "tool" }) {
  if (rows.length === 0) return null;
  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-sm font-semibold text-bone">{title}</h3>
      <ul className="flex flex-col gap-3">
        {rows.map((r) => (
          <li key={r.name} className="flex items-center gap-3" title={`${r.name}: ${withCommas(r.tokens)} tokens`}>
            {kind === "model" ? <ModelLogo name={r.name} size={30} /> : <ToolTile name={r.name} size={30} />}
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-3 text-[15px]">
                <span className="truncate text-bone">{r.name}</span>
                <span className="shrink-0 text-sm text-fog tabular">{pct(r.share)}</span>
              </div>
              <div className="h-2 rounded-full bg-panel-2" aria-hidden>
                <div className="h-2 rounded-full bg-bone" style={{ width: `${Math.max(2, r.share * 100)}%` }} />
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

const LEVELS = ["bg-panel-2", "bg-bone/20", "bg-bone/40", "bg-bone/65", "bg-bone"];

function ActivityMap({ heat }: { heat: { day: string; tokens: number }[] }) {
  const values = heat.map((h) => h.tokens).filter((t) => t > 0).sort((a, b) => a - b);
  const q = (p: number) => values[Math.min(values.length - 1, Math.floor(p * values.length))] ?? 0;
  const cuts = [q(0.25), q(0.5), q(0.75)];
  const level = (t: number) => (t <= 0 ? 0 : t <= cuts[0] ? 1 : t <= cuts[1] ? 2 : t <= cuts[2] ? 3 : 4);
  const weeks = Math.ceil(heat.length / 7);
  const active = values.length;

  return (
    <figure className="flex flex-col gap-2">
      <div
        className="grid grid-flow-col grid-rows-7 gap-[3px]"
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
      <figcaption className="flex items-center justify-between text-sm text-fog">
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
