import { unstable_cache } from "next/cache";
import { createPublicSupabaseClient } from "./supabase/server";
import { dayNumber, type UsageDay } from "./usage";

// Stats built from synced days (`npx aitokenmaxxing sync`). Every synced day is a public burn row
// whose `breakdown` holds the tool and model split, the cache share and the session count, so
// these numbers only summarize what profiles and the feed already show.

export type Share = { name: string; tokens: number; share: number };

export type SyncDay = {
  day: string; // YYYY-MM-DD, the person's local day
  tokens: number;
  cost: number;
  cacheShare: number | null;
  sessions: number;
  tools: { name: string; tokens: number }[];
  models: { name: string; tokens: number }[];
};

/** What everyone may see of someone's synced days, on their public profile. */
export type Insights = {
  activeDays: number;
  firstDay: string;
  last7: number;
  /** last7 vs the week before as a ratio change (0.25 = up 25%), null without a previous week. */
  weekChange: number | null;
  longestStreak: number;
  heat: { day: string; tokens: number }[];
  percentile: { value: number; people: number } | null;
};

export type WeekSnapshot = {
  totalTokens: number;
  /** Estimated cost at API prices of everything synced in the last seven days. */
  totalCost: number;
  /** Each model's estimated cost at API prices, biggest first. `share` is its part of the spend. */
  spend: { name: string; tokens: number; cost: number; share: number }[];
  people: number;
  leaders: { handle: string; displayName: string; avatarUrl: string | null; tokens: number; topModel: string | null }[];
  models: Share[];
  tools: Share[];
  /** The biggest synced day of the week, shown as an example burn. */
  showcase: {
    id: string;
    imageUrl: string;
    handle: string;
    displayName: string;
    avatarUrl: string | null;
    tokens: number;
    day: string;
    tools: Share[];
    models: Share[];
  } | null;
};

const DAY_MS = 24 * 60 * 60 * 1000;

function num(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function list(value: unknown): { name: string; tokens: number }[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((r): r is Record<string, unknown> => typeof r === "object" && r !== null)
    .map((r) => ({ name: typeof r.name === "string" ? r.name.slice(0, 80) : "", tokens: num(r.tokens) }))
    .filter((r) => r.name && r.tokens > 0);
}

/** A synced day's models with the estimated cost the CLI sent for each. */
function modelCosts(breakdown: unknown): { name: string; tokens: number; cost: number }[] {
  if (!breakdown || typeof breakdown !== "object" || Array.isArray(breakdown)) return [];
  const rows = (breakdown as Record<string, unknown>).models;
  if (!Array.isArray(rows)) return [];
  return rows
    .filter((r): r is Record<string, unknown> => typeof r === "object" && r !== null)
    .map((r) => ({
      name: typeof r.name === "string" ? r.name.slice(0, 80) : "",
      tokens: num(r.tokens),
      cost: num(r.cost),
    }))
    .filter((r) => r.name && r.cost > 0);
}

type BurnRow = { usage_day: string | null; tokens: number | string; cost: number | string | null; breakdown: unknown };

export function toSyncDay(row: BurnRow): SyncDay | null {
  if (!row.usage_day) return null;
  const b = row.breakdown && typeof row.breakdown === "object" && !Array.isArray(row.breakdown)
    ? (row.breakdown as Record<string, unknown>)
    : {};
  const share = Number(b.cacheShare);
  return {
    day: row.usage_day,
    tokens: num(row.tokens),
    cost: num(row.cost),
    cacheShare: b.cacheShare != null && share >= 0 && share <= 1 ? share : null,
    sessions: Number.isInteger(Number(b.sessions)) ? Math.max(0, Number(b.sessions)) : 0,
    tools: list(b.tools),
    models: list(b.models),
  };
}

function shares(totals: Map<string, number>, limit: number): Share[] {
  const sum = [...totals.values()].reduce((s, v) => s + v, 0) || 1;
  return [...totals.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([name, tokens]) => ({ name, tokens, share: tokens / sum }));
}

/** Pure: turns someone's synced days into the numbers on their public profile. */
export function buildInsights(input: SyncDay[], todayKey: string, peers?: Map<string, number>, userId?: string): Insights | null {
  const days = input.filter((d) => d.tokens > 0).sort((a, b) => a.day.localeCompare(b.day));
  if (days.length === 0) return null;

  const today = dayNumber(todayKey);
  let last7 = 0;
  let prev7 = 0;
  for (const d of days) {
    const age = today - dayNumber(d.day);
    if (age >= 0 && age < 7) last7 += d.tokens;
    else if (age >= 7 && age < 14) prev7 += d.tokens;
  }

  // Longest run of consecutive synced days.
  let longestStreak = 1;
  let run = 1;
  for (let i = 1; i < days.length; i++) {
    run = dayNumber(days[i].day) - dayNumber(days[i - 1].day) === 1 ? run + 1 : 1;
    longestStreak = Math.max(longestStreak, run);
  }

  let percentile: Insights["percentile"] = null;
  if (peers && userId && peers.size >= 5 && peers.has(userId)) {
    const mine = peers.get(userId) ?? 0;
    const others = [...peers.entries()].filter(([id]) => id !== userId);
    const below = others.filter(([, v]) => v < mine).length;
    percentile = { value: below / others.length, people: peers.size };
  }

  return {
    activeDays: days.length,
    firstDay: days[0].day,
    last7,
    // Only compare with a previous week the person was syncing for all of.
    weekChange: prev7 > 0 && dayNumber(days[0].day) <= today - 13 ? last7 / prev7 - 1 : null,
    longestStreak,
    heat: days.map(({ day, tokens }) => ({ day, tokens })),
    percentile,
  };
}

export function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

const PAGE = 1000;
const FIRST_ID = "00000000-0000-0000-0000-000000000000";

/**
 * Every row of a query. Supabase returns at most 1,000 at a time, whatever limit() says. `page` asks for the rows after
 * the last `key` seen, in its order, so rows that come and go meanwhile move no others. No two rows may share a key.
 */
export async function everyRow<Row>(
  page: (after: string) => PromiseLike<{ data: Row[] | null; error: unknown }>,
  key: (row: Row) => string,
  first = FIRST_ID,
): Promise<Row[]> {
  const rows: Row[] = [];
  for (let after = first; ; after = key(rows[rows.length - 1])) {
    const { data, error } = await page(after);
    if (error) throw error;
    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < PAGE) return rows;
  }
}

/** Totals per person over the last 30 days, for "more than X% of people". */
const peerTotals = unstable_cache(
  async (): Promise<[string, number][]> => {
    const supabase = createPublicSupabaseClient();
    if (!supabase) return [];
    const since = new Date(Date.now() - 29 * DAY_MS).toISOString().slice(0, 10);
    const rows = await everyRow(
      (after) => supabase.from("burns").select("id, user_id, tokens").eq("source", "sync").gte("usage_day", since).lte("usage_day", todayKey()).gt("id", after).order("id"),
      (row) => row.id,
    );
    const totals = new Map<string, number>();
    for (const r of rows) totals.set(r.user_id, (totals.get(r.user_id) ?? 0) + num(r.tokens));
    return [...totals.entries()];
  },
  ["peer-totals-30d"],
  { revalidate: 600 },
);

/**
 * Where someone's last 30 days rank among everyone who synced, as the share of other people they
 * burned more than. Null until 5 people have synced (too few to compare) or if they have not.
 */
export async function peerRank(userId: string): Promise<{ value: number; people: number } | null> {
  const peers = new Map(await peerTotals().catch(() => []));
  if (!userId || peers.size < 5 || !peers.has(userId)) return null;
  const mine = peers.get(userId) ?? 0;
  const others = [...peers.entries()].filter(([id]) => id !== userId);
  return { value: others.filter(([, v]) => v < mine).length / others.length, people: peers.size };
}

/** Someone's synced days, oldest first, with what each model cost. Throws when they can't be read. */
export async function usageDays(userId: string): Promise<UsageDay[]> {
  const supabase = createPublicSupabaseClient();
  if (!supabase || !userId) return [];
  // One post a day, so no two share a day. Posts without one don't pass `gt`.
  const rows = await everyRow(
    (after) =>
      supabase
        .from("burns")
        .select("usage_day, tokens, cost, breakdown")
        .eq("user_id", userId)
        .eq("source", "sync")
        .gt("usage_day", after)
        .order("usage_day"),
    (row) => row.usage_day!,
    "0001-01-01",
  );
  return rows.flatMap((row) => {
    const day = toSyncDay(row);
    if (!day) return [];
    const costs = new Map(modelCosts(row.breakdown).map((m) => [m.name, m.cost]));
    return [{ ...day, models: day.models.map((m) => ({ ...m, cost: costs.get(m.name) ?? 0 })) }];
  });
}

/** One person's public numbers. Returns null when they have not synced yet. */
export async function userInsights(userId: string): Promise<Insights | null> {
  try {
    const [days, peers] = await Promise.all([usageDays(userId), peerTotals().catch((): [string, number][] => [])]);
    return buildInsights(days, todayKey(), new Map(peers), userId);
  } catch {
    return null;
  }
}

/** The week without its leaders, because their names couldn't be read. */
class LeadersUnread extends Error {
  constructor(readonly week: WeekSnapshot, cause: unknown) {
    super("The names of the week's leaders couldn't be read", { cause });
  }
}

/**
 * Cached for five minutes. A read that fails throws, and the cache keeps the numbers it has: null or half a week would be
 * kept as well, and the pages would show that until the next try.
 */
const cachedWeek = unstable_cache(
  async (): Promise<WeekSnapshot | null> => {
    const supabase = createPublicSupabaseClient();
    if (!supabase) return null;
    const since = new Date(Date.now() - 6 * DAY_MS).toISOString().slice(0, 10);
    const data = await everyRow(
      (after) =>
        supabase
          .from("burns")
          .select("id, user_id, image_url, usage_day, tokens, cost, breakdown")
          .eq("source", "sync")
          .gte("usage_day", since)
          .lte("usage_day", todayKey()) // east of UTC it may be tomorrow already
          .gt("id", after)
          .order("id"),
      (row) => row.id,
    );

    const people = new Map<string, { tokens: number; models: Map<string, number> }>();
    const models = new Map<string, number>();
    const tools = new Map<string, number>();
    const spend = new Map<string, { tokens: number; cost: number }>();
    let totalTokens = 0;
    let totalCost = 0;
    let biggest: (typeof data)[number] | null = null;
    for (const row of data) {
      const d = toSyncDay(row);
      if (!d) continue;
      totalTokens += d.tokens;
      totalCost += d.cost;
      for (const m of modelCosts(row.breakdown)) {
        const t = spend.get(m.name) ?? { tokens: 0, cost: 0 };
        t.tokens += m.tokens;
        t.cost += m.cost;
        spend.set(m.name, t);
      }
      if (row.image_url && (!biggest || d.tokens > num(biggest.tokens))) biggest = row;
      const p = people.get(row.user_id) ?? { tokens: 0, models: new Map<string, number>() };
      p.tokens += d.tokens;
      for (const m of d.models) {
        p.models.set(m.name, (p.models.get(m.name) ?? 0) + m.tokens);
        models.set(m.name, (models.get(m.name) ?? 0) + m.tokens);
      }
      for (const t of d.tools) tools.set(t.name, (tools.get(t.name) ?? 0) + t.tokens);
      people.set(row.user_id, p);
    }

    const top = [...people.entries()].sort((a, b) => b[1].tokens - a[1].tokens).slice(0, 5);
    const ids = [...new Set([...top.map(([id]) => id), ...(biggest ? [biggest.user_id] : [])])];
    const profiles = new Map<string, { handle: string; display_name: string | null; avatar_url: string | null }>();
    let unread: unknown = null;
    if (ids.length) {
      const { data: rows, error } = await supabase.from("profiles").select("id, handle, display_name, avatar_url").in("id", ids);
      unread = error;
      for (const r of rows ?? []) profiles.set(r.id, r);
    }

    const bigDay = biggest ? toSyncDay(biggest) : null;
    const split = (rows: { name: string; tokens: number }[]) =>
      shares(new Map(rows.map((r) => [r.name, r.tokens])), 3);

    const modelSpend = [...spend.values()].reduce((sum, m) => sum + m.cost, 0) || 1;

    const week: WeekSnapshot = {
      totalTokens,
      totalCost,
      spend: [...spend.entries()]
        .sort((a, b) => b[1].cost - a[1].cost)
        .slice(0, 6)
        .map(([name, m]) => ({ name, tokens: m.tokens, cost: m.cost, share: m.cost / modelSpend })),
      people: people.size,
      leaders: top
        .filter(([id]) => profiles.has(id))
        .map(([id, p]) => {
          const profile = profiles.get(id)!;
          const topModel = [...p.models.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
          return {
            handle: profile.handle,
            displayName: profile.display_name || profile.handle,
            avatarUrl: profile.avatar_url,
            tokens: p.tokens,
            topModel,
          };
        }),
      models: shares(models, 5),
      tools: shares(tools, 5),
      showcase:
        biggest && bigDay && profiles.has(biggest.user_id)
          ? {
              id: biggest.id,
              imageUrl: biggest.image_url,
              handle: profiles.get(biggest.user_id)!.handle,
              displayName: profiles.get(biggest.user_id)!.display_name || profiles.get(biggest.user_id)!.handle,
              avatarUrl: profiles.get(biggest.user_id)!.avatar_url,
              tokens: bigDay.tokens,
              day: bigDay.day,
              tools: split(bigDay.tools),
              models: split(bigDay.models),
            }
          : null,
    };
    if (unread) throw new LeadersUnread(week, unread);
    return week;
  },
  ["week-snapshot-v3"],
  { revalidate: 300 },
);

/** The last seven days across everyone, for the landing page. */
export async function weekSnapshot(): Promise<WeekSnapshot | null> {
  return cachedWeek().catch((error) => {
    // Nothing in the cache yet: the totals are better than no week.
    if (error instanceof LeadersUnread) return error.week;
    throw error;
  });
}
