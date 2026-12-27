// Someone's own usage over a stretch of time, for their Usage page. Pure, so the page can switch
// between stretches without asking the server again.

export type UsageDay = {
  day: string; // YYYY-MM-DD, the person's local day
  tokens: number;
  cost: number;
  cacheShare: number | null;
  sessions: number;
  tools: { name: string; tokens: number }[];
  models: { name: string; tokens: number; cost: number }[];
};

/** How many days back, today included. Null is everything. */
export type Span = 7 | 30 | null;

export type UsageRow = { name: string; tokens: number; cost: number; share: number };
/** One bar: a day, or a week starting on `from` when everything is shown and that is a lot of days. */
export type UsageBar = { from: string; to: string; tokens: number };

export type UsageSummary = {
  tokens: number;
  cost: number;
  sessions: number;
  activeDays: number;
  /** Days the stretch covers: 7, 30, or everything since the first synced day. */
  length: number;
  /** Against the same number of days just before it (0.25 = up 25%). Null unless those were synced too. */
  change: number | null;
  /**
   * On a typical day (the median), how much of what was sent to the models was read from a cache, 0 to 1.
   * A day only says its own share, not how much was sent, so the days can't be added up. With
   * several computers a day's share is itself weighed by all their tokens, so it is near, not exact.
   * Null when none says.
   */
  cached: number | null;
  models: UsageRow[];
  tools: UsageRow[];
  bars: UsageBar[];
  best: { day: string; tokens: number } | null;
  /** The most days in a row. */
  longestRun: number;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_ROWS = 6;
const MAX_DAY_BARS = 45;

export const dayNumber = (day: string) => Math.floor(Date.parse(`${day}T00:00:00Z`) / DAY_MS);
export const dayKey = (n: number) => new Date(n * DAY_MS).toISOString().slice(0, 10);

/** Biggest first. What the days don't name (a day lists its six biggest models) is in the last row. */
function ranked(rows: { name: string; tokens: number; cost?: number }[], all: { tokens: number; cost: number }, other: string): UsageRow[] {
  const sums = new Map<string, { tokens: number; cost: number }>();
  for (const row of rows) {
    const sum = sums.get(row.name) ?? { tokens: 0, cost: 0 };
    sum.tokens += row.tokens;
    sum.cost += row.cost ?? 0;
    sums.set(row.name, sum);
  }
  const named = [...sums].map(([name, sum]) => ({ name, ...sum })).sort((a, b) => b.tokens - a.tokens);
  if (!named.length) return [];
  const sum = (list: typeof named, key: "tokens" | "cost") => list.reduce((n, row) => n + row[key], 0);
  const total = Math.max(all.tokens, sum(named, "tokens")) || 1;
  const missing = total - sum(named, "tokens");
  const extra = missing > 0;
  const shown = named.slice(0, named.length + (extra ? 1 : 0) > MAX_ROWS ? MAX_ROWS - 1 : MAX_ROWS);
  const top = shown.map((row) => ({ ...row, share: row.tokens / total }));
  if (shown.length === named.length && !extra) return top;
  const tokens = total - sum(shown, "tokens");
  return [...top, { name: `Other ${other}`, tokens, cost: Math.max(0, all.cost - sum(shown, "cost")), share: tokens / total }];
}

export function summarize(all: UsageDay[], today: string, span: Span): UsageSummary {
  const synced = all.filter((d) => d.tokens > 0).sort((a, b) => a.day.localeCompare(b.day));
  // Someone east of here may have synced a day that has not begun for the clock being used.
  const last = Math.max(dayNumber(today), synced.length ? dayNumber(synced[synced.length - 1].day) : 0);
  const first = synced.length ? dayNumber(synced[0].day) : last;
  const start = span ? last - span + 1 : first;
  const days = synced.filter((d) => dayNumber(d.day) >= start);
  const sum = (list: UsageDay[], key: "tokens" | "cost" | "sessions") => list.reduce((n, d) => n + d[key], 0);

  const tokens = sum(days, "tokens");
  const before = span ? synced.filter((d) => dayNumber(d.day) >= start - span && dayNumber(d.day) < start) : [];
  const prior = sum(before, "tokens");

  const cached = days.flatMap((d) => (d.cacheShare == null ? [] : [d.cacheShare])).sort((a, b) => a - b);
  const middle = (cached.length - 1) / 2;

  const byDay = new Map(days.map((d) => [d.day, d.tokens]));
  const length = last - start + 1;
  const step = length > MAX_DAY_BARS ? 7 : 1;
  const bars: UsageBar[] = [];
  // Weeks count back from today, so the newest one is always whole.
  for (let to = last; to >= start; to -= step) {
    const from = Math.max(start, to - step + 1);
    let total = 0;
    for (let n = from; n <= to; n++) total += byDay.get(dayKey(n)) ?? 0;
    bars.unshift({ from: dayKey(from), to: dayKey(to), tokens: total });
  }

  let longestRun = 0;
  let run = 0;
  days.forEach((d, i) => {
    run = i > 0 && dayNumber(d.day) - dayNumber(days[i - 1].day) === 1 ? run + 1 : 1;
    longestRun = Math.max(longestRun, run);
  });

  const best = days.reduce<UsageDay | null>((top, d) => (!top || d.tokens > top.tokens ? d : top), null);

  return {
    tokens,
    cost: sum(days, "cost"),
    sessions: sum(days, "sessions"),
    activeDays: days.length,
    length,
    change: span && prior > 0 && first <= start - span ? tokens / prior - 1 : null,
    cached: cached.length ? (cached[Math.floor(middle)] + cached[Math.ceil(middle)]) / 2 : null,
    models: ranked(days.flatMap((d) => d.models), { tokens, cost: sum(days, "cost") }, "models"),
    tools: ranked(days.flatMap((d) => d.tools), { tokens, cost: 0 }, "tools"),
    bars,
    best: best && { day: best.day, tokens: best.tokens },
    longestRun,
  };
}

/** Average per synced day for Monday to Sunday, once two weeks cover most of the week. Null before that. */
export function weekdays(all: UsageDay[]): { name: string; tokens: number }[] | null {
  const names = ["Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays", "Sundays"];
  const sums = names.map(() => ({ tokens: 0, days: 0 }));
  const synced = all.filter((d) => d.tokens > 0);
  for (const d of synced) {
    const at = (new Date(`${d.day}T00:00:00Z`).getUTCDay() + 6) % 7;
    sums[at].tokens += d.tokens;
    sums[at].days += 1;
  }
  if (synced.length < 14 || sums.filter((s) => s.days > 0).length < 5) return null;
  return names.map((name, i) => ({ name, tokens: sums[i].days ? sums[i].tokens / sums[i].days : 0 }));
}
