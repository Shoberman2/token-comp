"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ActivityMap } from "../ActivityMap";
import { DailyWallet } from "../DailyWallet";
import { compact, usd, withCommas } from "@/lib/format";
import { summarize, weekdays, type Span, type UsageBar, type UsageDay, type UsageRow, type UsageSummary } from "@/lib/usage";
import { localDateKey, palette, styleIndex } from "@/lib/wallet";

const SPANS: { span: Span; label: string; during: string; before: string }[] = [
  { span: 7, label: "7 days", during: "in the last 7 days", before: "the 7 days before" },
  { span: 30, label: "30 days", during: "in the last 30 days", before: "the 30 days before" },
  { span: null, label: "All time", during: "so far", before: "" },
];

function date(day: string, options: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" }) {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { ...options, timeZone: "UTC" });
}

/** Whole dollars, in thousands from $10,000. */
function money(n: number) {
  return n >= 10_000 ? `$${compact(n)}` : n >= 1 ? `$${withCommas(n)}` : usd(n);
}

/** Three figures at most, for over a narrow bar. */
function brief(n: number) {
  return compact(n).replace(/^(\d{2,}\.\d)(?=\D)/, (v) => String(Math.round(Number(v))));
}

function pct(share: number) {
  const p = share * 100;
  return p > 0 && p < 1 ? "<1%" : `${Math.round(p)}%`;
}

/** The local day, which can be another one than the server's. */
function useToday(server: string) {
  return useSyncExternalStore(
    (change) => {
      window.addEventListener("focus", change);
      return () => window.removeEventListener("focus", change);
    },
    () => localDateKey(new Date()),
    () => server,
  );
}

/** Your own numbers. One switch sets the time for all of them, and every number says what it counts. */
export function UsagePage({ days, todayKey, handle }: { days: UsageDay[]; todayKey: string; handle: string }) {
  const today = useToday(todayKey);
  const [picked, setPicked] = useState<Span | undefined>();
  // Open on a stretch that has something in it.
  const span = picked !== undefined ? picked : (SPANS.find((s) => summarize(days, today, s.span).tokens > 0)?.span ?? null);
  const { during, before } = SPANS.find((s) => s.span === span)!;
  const usage = summarize(days, today, span);
  const week = weekdays(days);

  // The numbers, then the wallet, then the details. On a computer the wallet stands beside both.
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-14 @5xl/page:grid-cols-[minmax(0,1fr)_400px] @5xl/page:grid-rows-[auto_1fr]">
      <div className="flex min-w-0 flex-col gap-8">
        <div role="group" aria-label="Time" className="flex w-full rounded-full bg-panel-2 p-1 sm:w-fit">
          {SPANS.map((s) => (
            <button
              key={s.label}
              type="button"
              aria-pressed={s.span === span}
              onClick={() => setPicked(s.span)}
              className={`h-10 flex-1 rounded-full px-5 text-[16px] font-semibold transition-colors sm:flex-none ${
                s.span === span ? "bg-bone text-ink" : "text-fog hover:text-bone"
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
        <Totals usage={usage} during={during} before={before} />
      </div>

      <div className="min-w-0 @5xl/page:sticky @5xl/page:top-10 @5xl/page:col-start-2 @5xl/page:row-span-2 @5xl/page:row-start-1">
        <DailyWallet days={days.slice(-9)} todayKey={todayKey} />
      </div>

      <div className="flex min-w-0 flex-col gap-14">
        {usage.tokens > 0 ? (
          <>
            <Bars usage={usage} />
            <Ranked title="Models" rows={usage.models} withCost />
            <Ranked title="Tools" rows={usage.tools} />
            <NewAndRepeated usage={usage} />
          </>
        ) : null}
        {week ? <Weekdays week={week} /> : null}
        <Section title="Last 26 Weeks">
          <ActivityMap days={days} today={today} />
        </Section>
        <p className="text-[16px] leading-relaxed text-fog">
          Only you can see this page. Everyone can see{" "}
          <Link href={`/u/${handle}`} className="font-semibold text-bone underline underline-offset-4">
            your public profile
          </Link>
          , with your streak and token totals, and each day you post, with its models, tools and estimated cost.
        </p>
      </div>
    </div>
  );
}

function Section({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 className="font-display text-[26px] font-bold leading-tight tracking-[-0.03em]">{title}</h2>
        {note ? <p className="text-[16px] text-fog tabular">{note}</p> : null}
      </div>
      {children}
    </section>
  );
}

function Totals({ usage, during, before }: { usage: UsageSummary; during: string; before: string }) {
  const { change } = usage;
  return (
    <section aria-label="Totals" className="flex flex-col gap-8">
      <div aria-live="polite">
        <p className="font-display text-[72px] font-bold leading-[0.95] tracking-[-0.06em] tabular sm:text-[88px]">{compact(usage.tokens)}</p>
        <p className="mt-3 text-[18px] text-fog">
          tokens {during}
          {change != null ? (
            <strong className="font-semibold text-bone">
              , {change >= 0 ? "up" : "down"} {pct(Math.abs(change))} on {before}
            </strong>
          ) : null}
        </p>
      </div>
      <dl className="grid gap-x-8 gap-y-7 sm:grid-cols-3">
        {usage.cost > 0 ? (
          <Fact value={money(usage.cost)} label="What it would cost" note="At public API prices. An estimate, not a bill." />
        ) : null}
        {usage.sessions > 0 ? (
          <Fact
            value={withCommas(usage.sessions)}
            label={usage.sessions === 1 ? "Session" : "Sessions"}
            note={`${compact(usage.tokens / usage.sessions)} tokens in each, on average.`}
          />
        ) : null}
        <Fact
          value={`${usage.activeDays} of ${usage.length}`}
          label="Days you used AI"
          note={usage.longestRun > 1 ? `Your longest run was ${usage.longestRun} days in a row.` : "Sync every day to start a streak."}
        />
      </dl>
    </section>
  );
}

function Fact({ value, label, note }: { value: string; label: string; note: string }) {
  return (
    <div className="flex flex-col">
      <dt className="order-2 mt-1 text-[16px] font-semibold text-bone">{label}</dt>
      <dd className="order-1 font-display text-[32px] font-bold leading-none tracking-[-0.04em] tabular">{value}</dd>
      <dd className="order-3 mt-1 text-[16px] leading-snug text-fog">{note}</dd>
    </div>
  );
}

function Bars({ usage }: { usage: UsageSummary }) {
  const [at, setAt] = useState<number | null>(null);
  const weekly = usage.bars.some((b) => b.from !== b.to);
  const top = Math.max(...usage.bars.map((b) => b.tokens));
  const name = (b: UsageBar) =>
    b.from === b.to ? date(b.from, { weekday: "short", month: "short", day: "numeric" }) : `${date(b.from)} to ${date(b.to)}`;
  const shown = at != null ? usage.bars[at] : null;
  const few = usage.bars.length <= 10;
  // With many bars only some are named, counting back from the newest.
  const every = few ? 1 : Math.ceil(usage.bars.length / 5);

  return (
    <Section
      title={weekly ? "Week By Week" : "Day By Day"}
      note={
        shown
          ? `${name(shown)}: ${shown.tokens ? `${compact(shown.tokens)} tokens` : "nothing synced"}`
          : usage.best
            ? `Best day: ${date(usage.best.day, { weekday: "short", month: "short", day: "numeric" })}, ${compact(usage.best.tokens)}`
            : undefined
      }
    >
      <ol className="flex h-52 items-stretch gap-[3px] sm:gap-1.5" onPointerLeave={() => setAt(null)}>
        {usage.bars.map((b, i) => (
          <li
            key={b.to}
            className="group relative flex min-w-0 flex-1 flex-col justify-end gap-2"
            onPointerEnter={() => setAt(i)}
            onPointerDown={() => setAt(i)}
          >
            <span className="sr-only">
              {name(b)}: {compact(b.tokens)} tokens
            </span>
            {few && b.tokens > 0 ? (
              <span aria-hidden className="text-center text-[14px] font-semibold tabular text-bone">
                {brief(b.tokens)}
              </span>
            ) : null}
            <span
              aria-hidden
              className={`mx-auto w-full max-w-16 rounded-lg transition-[height,background-color] duration-300 ${
                b.tokens === 0 ? "bg-panel-2" : at === null || at === i ? "bg-bone" : "bg-smoke"
              }`}
              style={{ height: b.tokens ? `max(6px, ${(b.tokens / top) * (few ? 74 : 84)}%)` : 6 }}
            />
            <span aria-hidden className="relative h-5 text-[14px] text-fog">
              {(usage.bars.length - 1 - i) % every === 0 ? (
                <span className={`absolute whitespace-nowrap ${few ? "inset-x-0 text-center" : i === usage.bars.length - 1 ? "right-0" : "left-1/2 -translate-x-1/2"}`}>
                  {few && !weekly ? date(b.from, { weekday: "short" }) : date(b.to)}
                </span>
              ) : null}
            </span>
          </li>
        ))}
      </ol>
    </Section>
  );
}

function Ranked({ title, rows, withCost }: { title: string; rows: UsageRow[]; withCost?: boolean }) {
  if (!rows.length) return null;
  const top = rows.reduce((n, r) => Math.max(n, r.share), 0);
  const cost = withCost && rows.some((r) => r.cost > 0);
  return (
    <Section title={title}>
      <table className="w-full border-separate border-spacing-y-1.5 text-[16px]">
        <thead className="text-left text-[15px] text-fog">
          <tr>
            <th scope="col" className="font-normal">Name</th>
            <th scope="col" className="pl-4 text-right font-normal">Share</th>
            <th scope="col" className="pl-4 text-right font-normal">Tokens</th>
            {cost ? <th scope="col" className="pl-4 text-right font-normal">Cost</th> : null}
          </tr>
        </thead>
        <tbody className="tabular">
          {rows.map((r) => (
            <tr key={r.name}>
              <th scope="row" className="w-full max-w-0 py-1.5 text-left font-normal">
                <span className="block truncate font-semibold text-bone">{r.name}</span>
                <span aria-hidden className="mt-2 block h-2.5 rounded-full" style={{ width: `${Math.max(1.5, (r.share / top) * 100)}%`, background: palette[styleIndex(r.name)].mid }} />
              </th>
              <td className="pl-4 text-right align-top leading-9 font-semibold text-bone">{pct(r.share)}</td>
              <td className="pl-4 text-right align-top leading-9 text-fog">{compact(r.tokens)}</td>
              {cost ? <td className="pl-4 text-right align-top leading-9 text-fog">{r.cost > 0 ? money(r.cost) : ""}</td> : null}
            </tr>
          ))}
        </tbody>
      </table>
    </Section>
  );
}

function NewAndRepeated({ usage }: { usage: UsageSummary }) {
  if (usage.repeated == null) return null;
  const share = usage.repeated / usage.tokens;
  const fresh = usage.tokens - usage.repeated;
  return (
    <Section title="New And Repeated Text">
      <div aria-hidden className="flex h-12 gap-1 overflow-hidden rounded-2xl">
        <span className="bg-smoke" style={{ width: `${share * 100}%` }} />
        <span className="min-w-1.5 flex-1 bg-[#f15724]" />
      </div>
      <dl className="grid grid-cols-2 gap-8">
        <Fact value={compact(usage.repeated)} label={`Repeated, ${pct(share)}`} note="Earlier parts of a conversation, read again." />
        <Fact value={compact(fresh)} label={`New, ${pct(1 - share)}`} note="What you and the models wrote." />
      </dl>
      <p className="max-w-[62ch] text-[16px] leading-relaxed text-fog">
        A coding tool sends the whole conversation again with every message, so most tokens are repeats. They are read from a
        cache, which costs less than new text.
      </p>
    </Section>
  );
}

function Weekdays({ week }: { week: { name: string; tokens: number }[] }) {
  const top = week.reduce((a, b) => (b.tokens > a.tokens ? b : a));
  return (
    <Section title={`Busiest On ${top.name}`} note="Average day, all time">
      <ol className="grid grid-cols-7 gap-1.5 sm:gap-3">
        {week.map((d) => (
          <li key={d.name} className="flex h-44 flex-col items-center justify-end gap-2">
            <span className="text-[14px] font-semibold tabular text-bone">{d.tokens ? brief(d.tokens) : ""}</span>
            <span
              aria-hidden
              className={`w-full max-w-16 rounded-lg ${d === top ? "bg-bone" : d.tokens ? "bg-smoke" : "bg-panel-2"}`}
              style={{ height: `max(6px, ${(d.tokens / top.tokens) * 68}%)` }}
            />
            <span className="text-[14px] text-fog">
              <span className="sr-only">{d.name}</span>
              <span aria-hidden>{d.name.slice(0, 3)}</span>
            </span>
          </li>
        ))}
      </ol>
    </Section>
  );
}
