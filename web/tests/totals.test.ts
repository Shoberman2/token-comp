import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { POST as block } from "@/app/api/blocks/route";
import { GET as discover } from "@/app/api/discover/route";
import { GET as feed } from "@/app/api/feed/route";
import { GET as leaderboard } from "@/app/api/leaderboard/route";
import { GET as me } from "@/app/api/me/route";
import { POST as join } from "@/app/api/orgs/join/route";
import { POST as createOrg } from "@/app/api/orgs/route";
import { GET as profile } from "@/app/api/profile/route";
import { GET as stats } from "@/app/api/stats/route";
import sitemap from "@/app/sitemap";
import ToolPage from "@/app/(site)/tools/[slug]/page";
import { everyRow, weekSnapshot } from "@/lib/insights";
import { teamTotals } from "@/lib/store";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { burn, call, follow, person, sql, startSupabase, type Person } from "./support/supabase";

startSupabase();

const DAY = 24 * 60 * 60 * 1000;
const utcDay = (daysAgo: number) => new Date(Date.now() - daysAgo * DAY).toISOString().slice(0, 10);
const client = (who?: Person) =>
  createServerSupabaseClient(new Request("http://site.test", { headers: who ? { authorization: `Bearer ${who.token}` } : {} }));
const board = async (range: string, as?: Person) => (await call(leaderboard, "GET", { as, path: `/?range=${range}` })).body.entries;
const profileOf = async (who: Person, as?: Person) => (await call(profile, "GET", { as, path: `/?handle=${who.handle}` })).body.profile;

// Busy has the newest 1,500 posts: 100 a day for 15 days. Everything Vet posted is older than those.
let vet: Person;
let busy: Person;
let fan: Person;
beforeAll(async () => {
  [vet, busy, fan] = [await person("vet"), await person("busy"), await person("fan")];
  await follow(fan, vet);
  for (const daysAgo of [100, 101, 102]) await burn(vet, 5_000_000, daysAgo);
  await sql(
    `insert into public.burns (user_id, tokens, cost, model, image_url, created_at)
     select $1, case when n = 1490 then 900 else 100 end, 1, case when n = 1490 then 'Biggest' else 'Codex' end,
            'https://example.com/' || n || '.png', now() - make_interval(days => (n - 1) / 100)
       from generate_series(1, 1500) n`,
    [busy.id],
  );
});

describe("more posts than Supabase sends at once", () => {
  it("the site's totals count all of them", async () => {
    expect((await call(stats, "GET")).body).toEqual({ burned: 15_150_800, posts: 1503, burners: 2 });
  });

  it("the leaderboard counts all of them", async () => {
    expect(await board("all")).toEqual([
      expect.objectContaining({ rank: 1, handle: vet.handle, totalTokens: 15_000_000, posts: 3, topBurn: 5_000_000, streak: 0 }),
      {
        rank: 2, handle: busy.handle, displayName: "busy", avatar: "", totalTokens: 150_800, posts: 1500,
        topBurn: 900, imageUrl: "https://example.com/1490.png", model: "Biggest", streak: 15, lastBurnAt: expect.stringContaining(utcDay(0)),
      },
    ]);
    // A window counts its own posts only, the streak still counts every day.
    expect(await board("week")).toEqual([expect.objectContaining({ rank: 1, handle: busy.handle, posts: 700, totalTokens: 70_000, topBurn: 100, model: "Codex", streak: 15 })]);
  });

  it("a profile keeps its numbers and posts, however much others post", async () => {
    const { burns, ...numbers } = await profileOf(vet);
    expect(numbers).toMatchObject({
      posts: 3, totalTokens: 15_000_000, bestBurn: 5_000_000, bestDayTokens: 5_000_000, bestDayDate: utcDay(100), streak: 0, postedToday: false, rank: 1,
    });
    expect(burns.map((b: { createdAt: string }) => b.createdAt.slice(0, 10))).toEqual([utcDay(100), utcDay(101), utcDay(102)]);
  });

  it("someone with more than 1,000 posts gets numbers from all, and the newest 1,000 posts", async () => {
    const { burns, ...numbers } = await profileOf(busy);
    expect(numbers).toMatchObject({ posts: 1500, totalTokens: 150_800, bestBurn: 900, bestDayTokens: 10_800, bestDayDate: utcDay(14), streak: 15, postedToday: true, rank: 2 });
    expect(burns).toHaveLength(1000);
    expect((await call(me, "GET", { as: busy })).body).toEqual({
      handle: busy.handle, displayName: "busy", streak: 15, postedToday: true, posts: 1500, totalTokens: 150_800, bestDayTokens: 10_800, bestDayDate: utcDay(14),
    });
  });

  it("the feed finds the older posts of who you follow", async () => {
    const { body } = await call(feed, "GET", { as: fan });
    expect(body.discover).toBe(false);
    expect(body.burns.map((b: { handle: string }) => b.handle)).toEqual([vet.handle, vet.handle, vet.handle]);
    // Following nobody who posted shows the newest posts of everybody.
    const everybody = (await call(feed, "GET", { path: `/?handle=${(await person("new")).handle}` })).body;
    expect([everybody.discover, everybody.burns.length]).toEqual([true, 100]);
  });

  it("suggestions rank by every post, leave out who you follow, and end with the newest people", async () => {
    const late = await person("late");
    const { suggestions } = (await call(discover, "GET", { as: busy })).body;
    expect(suggestions.slice(0, 2)).toEqual([
      { handle: vet.handle, displayName: "vet", totalTokens: 15_000_000, posts: 3, avatarUrl: null },
      { handle: late.handle, displayName: "late", totalTokens: 0, posts: 0, avatarUrl: null },
    ]);
    expect((await call(discover, "GET", { as: fan })).body.suggestions[0]).toMatchObject({ handle: busy.handle, totalTokens: 150_800, posts: 1500 });
  });
});

it("equal totals have one order everywhere: who posted last comes first", async () => {
  const [first, last] = [await person("first"), await person("last")];
  await burn(last, 40_000_000, 201);
  await burn(first, 40_000_000, 202);
  expect((await board("all")).slice(0, 2).map((e: { handle: string }) => e.handle)).toEqual([last.handle, first.handle]);
  expect([(await profileOf(last)).rank, (await profileOf(first)).rank]).toEqual([1, 2]);
});

// A synced day is the person's own: the evening of the 24th in New York is the 25th in UTC.
describe("synced days", () => {
  const sync = (who: Person, day: string, tokens: number, lastWork: string) =>
    sql(
      `insert into public.burns (user_id, tokens, cost, model, image_url, source, usage_day, created_at)
       values ($1, $2, 1, 'Codex', 'https://example.com/a.png', 'sync', $3, $4)`,
      [who.id, tokens, day, lastWork],
    );
  /** What the database's own function says at another moment than now. */
  const streakAt = async (who: Person, moment: string) => {
    const [{ made }] = await sql<{ made: string }>("select pg_get_functiondef('public.burn_streak(uuid)'::regprocedure) as made");
    await sql(made.replace("public.burn_streak(", "public.streak_at(").replaceAll("now()", `timestamptz '${moment}'`));
    return (await sql<{ streak: number }>("select public.streak_at($1) as streak", [who.id]))[0].streak;
  };

  it("in a row are a streak, and two of them are never one best day", async () => {
    const owl = await person("owl");
    // New York is at UTC-5: all but the last of these days ended after midnight UTC.
    for (const [day, tokens, lastWork] of [
      ["2026-12-19", 713, "2026-12-20T04:59:00Z"],
      ["2026-12-20", 521, "2026-12-21T04:36:00Z"],
      ["2026-12-21", 804, "2026-12-22T03:19:00Z"],
      ["2026-12-22", 323, "2026-12-23T04:59:00Z"],
      ["2026-12-23", 945, "2026-12-24T04:59:00Z"],
      ["2026-12-24", 5_503, "2026-12-25T04:59:00Z"],
      ["2026-12-25", 3_020, "2026-12-25T19:21:00Z"],
    ] as const) await sync(owl, day, tokens, lastWork);

    expect(await profileOf(owl)).toMatchObject({ posts: 7, totalTokens: 11_829, bestBurn: 5_503, bestDayTokens: 5_503, bestDayDate: "2026-12-24" });
    expect(await sql("select day, tokens from public.profile_best_days where user_id = $1", [owl.id])).toEqual([{ day: "2026-12-24", tokens: 5_503 }]);
    expect(await streakAt(owl, "2026-12-25T19:30:00Z")).toBe(7);
    // The 26th, half past seven in the evening. It is the 27th in UTC, but there is time left to sync.
    expect(await streakAt(owl, "2026-12-27T00:30:00Z")).toBe(7);
    // The 27th, and the 26th is over everywhere without a post.
    expect(await streakAt(owl, "2026-12-27T11:59:00Z")).toBe(7);
    expect(await streakAt(owl, "2026-12-27T12:00:00Z")).toBe(0);
  });

  it("count from the moment they start, which is before UTC in Tokyo", async () => {
    const early = await person("early");
    await sync(early, "2026-12-25", 10, "2026-12-25T12:00:00Z");
    await sync(early, "2026-12-26", 10, "2026-12-25T23:00:00Z"); // eight in the morning
    expect(await streakAt(early, "2026-12-25T23:05:00Z")).toBe(2);
  });

  it("of yesterday's date in UTC, synced just now, are done for today", async () => {
    const evening = await person("evening");
    await sync(evening, utcDay(1), 10, new Date().toISOString());
    expect(await profileOf(evening)).toMatchObject({ postedToday: true, streak: 1 });
  });

  it("and screenshots add up to one streak, and a screenshot still counts on its UTC date", async () => {
    const both = await person("both");
    const picture = (at: string) => sql("insert into public.burns (user_id, tokens, image_url, created_at) values ($1, 5, 'https://example.com/a.png', $2)", [both.id, at]);
    await picture("2026-12-25T15:00:00Z");
    expect(await streakAt(both, "2026-12-26T23:59:00Z")).toBe(1);
    expect(await streakAt(both, "2026-12-27T00:00:00Z")).toBe(0);
    await sync(both, "2026-12-24", 100, "2026-12-25T01:00:00Z");
    await sync(both, "2026-12-25", 200, "2026-12-26T01:00:00Z");
    await picture("2026-12-26T01:10:00Z");
    expect(await streakAt(both, "2026-12-26T01:30:00Z")).toBe(3);
    expect(await profileOf(both)).toMatchObject({ bestDayTokens: 205, bestDayDate: "2026-12-25" });
  });
});

describe("a team", () => {
  it("adds up every post of its members, not the newest 50", async () => {
    const { org } = (await call(createOrg, "POST", { as: vet, body: { name: "Everybody", visibility: "public" } })).body;
    await call(join, "POST", { as: busy, body: { code: org.join_code } });
    await call(join, "POST", { as: fan, body: { code: org.join_code } });
    expect(await teamTotals(org.id, await client())).toEqual(new Map([[vet.id, 15_000_000], [busy.id, 150_800]]));
  });

  it("that is private adds up for its members only", async () => {
    const { org } = (await call(createOrg, "POST", { as: vet, body: { name: "Closed", visibility: "private" } })).body;
    expect((await teamTotals(org.id, await client(vet))).get(vet.id)).toBe(15_000_000);
    for (const who of [undefined, busy]) expect((await teamTotals(org.id, await client(who))).size).toBe(0);
  });
});

it("reads every row of a long list once, not the first 1,000", async () => {
  const supabase = (await client())!;
  const rows = await everyRow(
    (after) => supabase.from("burns").select("id").eq("user_id", busy.id).gt("id", after).order("id"),
    (row) => row.id,
  );
  expect(new Set(rows.map((r) => r.id)).size).toBe(1500);
  expect(rows).toHaveLength(1500);
  await expect(everyRow(async () => ({ data: null, error: new Error("down") }), String)).rejects.toThrow("down");
});

it("the site map lists everybody who posted, not only those among the newest posts", async () => {
  const urls = (await sitemap()).map((page) => page.url);
  for (const who of [vet, busy]) expect(urls.filter((url) => url.endsWith(`/u/${who.handle}`))).toHaveLength(1);
  expect(urls.some((url) => url.endsWith(`/u/${fan.handle}`))).toBe(false);
});

it("a site map and a team hold more than 1,000 people", async () => {
  const { org } = (await call(createOrg, "POST", { as: vet, body: { name: "Crowd", visibility: "public" } })).body;
  await sql("insert into auth.users (id, email) select gen_random_uuid(), 'crowd' || n || '@example.com' from generate_series(1, 1100) n");
  await sql("insert into public.profiles (id, handle, display_name) select id, split_part(email, '@', 1), 'Crowd' from auth.users where email like 'crowd%' on conflict (id) do nothing");
  await sql("insert into public.organization_members (org_id, user_id) select $1, id from auth.users where email like 'crowd%'", [org.id]);
  await sql("insert into public.burns (user_id, tokens, image_url) select id, 1, 'https://example.com/a.png' from auth.users where email like 'crowd%'");
  expect((await sitemap()).filter((page) => page.url.includes("/u/crowd"))).toHaveLength(1100);
  expect((await teamTotals(org.id, await client())).size).toBe(1101);
  await sql("delete from auth.users where email like 'crowd%'");
});

// These change what the people above can see, so they come last.
describe("hidden people and posts", () => {
  it("someone you blocked leaves the numbers you see, and nobody else's", async () => {
    const { org } = (await call(createOrg, "POST", { as: vet, body: { name: "Mixed", visibility: "public" } })).body;
    await call(join, "POST", { as: busy, body: { code: org.join_code } });
    const before = (await profileOf(busy, fan)).rank;
    await call(block, "POST", { as: fan, body: { userId: vet.id } });
    expect((await board("all", fan)).map((e: { handle: string }) => e.handle)).not.toContain(vet.handle);
    expect((await profileOf(busy, fan)).rank).toBe(before - 1);
    expect([...(await teamTotals(org.id, await client(fan))).keys()]).toEqual([busy.id]);
    expect((await call(feed, "GET", { as: fan })).body.discover).toBe(true);
    expect((await profileOf(busy)).rank).toBe(before);
  });

  it("a post three people reported counts for nobody", async () => {
    const eve = await person("eve");
    await burn(eve, 1_000);
    const post = await burn(eve, 90_000_000);
    const posts = (await call(stats, "GET")).body.posts;
    expect(await profileOf(eve)).toMatchObject({ posts: 2, totalTokens: 90_001_000, rank: 1 });
    for (const reporter of [vet, busy, fan]) {
      await sql("insert into public.reports (reporter_id, burn_id, reason) values ($1, $2, 'Spam')", [reporter.id, post]);
    }
    for (const as of [undefined, eve]) {
      expect(await profileOf(eve, as)).toMatchObject({ posts: 1, totalTokens: 1_000, bestBurn: 1_000, bestDayTokens: 1_000 });
      expect((await board("day", as)).find((e: { handle: string }) => e.handle === eve.handle)).toMatchObject({ totalTokens: 1_000, posts: 1 });
    }
    expect((await call(stats, "GET")).body.posts).toBe(posts - 1);
  });
});

// The home page, the leaderboard and the tool pages show these from a cache.
describe("this week's numbers", () => {
  /** What `read` gives while the database refuses one table. */
  const without = async <T>(table: string, read: () => Promise<T>) => {
    const answer = globalThis.fetch;
    vi.stubGlobal("fetch", (input: string, init?: RequestInit) =>
      String(input).includes(`/rest/v1/${table}?`)
        ? Promise.resolve(Response.json({ code: "57014", message: "canceling statement due to statement timeout" }, { status: 500 }))
        : answer(input, init));
    return read().finally(() => vi.stubGlobal("fetch", answer));
  };
  /** As on a server that has nothing in its cache yet. */
  const fresh = async () => {
    vi.resetModules();
    return (await import("@/lib/insights")).weekSnapshot;
  };
  let who: Person;
  beforeAll(async () => {
    who = await person("weekly");
    await sql(
      `insert into public.burns (user_id, tokens, cost, model, image_url, source, usage_day, breakdown, created_at)
       values ($1, 90000000, 1, 'Codex', 'https://example.com/week.png', 'sync', $2, $3, now())`,
      [who.id, utcDay(1), JSON.stringify({ tools: [{ name: "Codex", tokens: 89_980_000 }, { name: "OpenCode", tokens: 20_000 }] })],
    );
  });

  it.each(["burns", "profiles"])("stay as they are when a read of %s fails", async (table) => {
    const week = await weekSnapshot();
    expect(week?.leaders.map((l) => l.handle)).toContain(who.handle);
    expect(await without(table, weekSnapshot)).toEqual(week);
    expect(await weekSnapshot()).toEqual(week);
  });

  it.each([["codex", "Codex", "100%", "90M"], ["opencode", "OpenCode", "&lt;1%", "20K"]])("on the page of %s", async (slug, name, share, tokens) => {
    const page = renderToStaticMarkup(await ToolPage({ params: Promise.resolve({ slug }) })).replace(/<[^>]+>/g, "");
    expect(page).toContain(`This week ${name} made up ${share} of all tokens synced on aitokenmaxxing, ${tokens} in total.`);
  });

  it("with nothing in the cache yet, are the totals without the leaders, and only until the names can be read", async () => {
    const read = await fresh();
    const half = await without("profiles", read);
    expect(half).toMatchObject({ totalTokens: expect.any(Number), leaders: [], showcase: null });
    expect(half!.totalTokens).toBeGreaterThanOrEqual(90_000_000);
    expect((await read())?.leaders.map((l) => l.handle)).toContain(who.handle);
  });

  it("with nothing in the cache yet, are an error when they can't be read at all", async () => {
    const read = await fresh();
    await expect(without("burns", read)).rejects.toMatchObject({ code: "57014" });
    expect((await read())?.totalTokens).toBeGreaterThanOrEqual(90_000_000);
  });
});
