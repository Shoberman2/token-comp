import { readdirSync } from "node:fs";
import { beforeAll, expect, it, vi } from "vitest";
import { AuthApiError, AuthRetryableFetchError } from "@supabase/supabase-js";
import { NextRequest } from "next/server";
import { GET as leaderboard } from "@/app/api/leaderboard/route";
import { POST as block } from "@/app/api/blocks/route";
import { buildInsights, usageDays } from "@/lib/insights";
import { nextStep } from "@/lib/ranks";
import { SITE_PAGES, sitePage } from "@/lib/site-pages";
import type { Board } from "@/lib/types";
import { summarize, weekdays, type UsageDay } from "@/lib/usage";
import { burn, call, follow, person, sql, startSupabase, type Person } from "./support/supabase";

startSupabase();

const board = async (query: string, as?: Person | string) => (await call(leaderboard, "GET", { as: as as Person, path: `/?${query}` })).body;
const names = (entries: { handle: string }[]) => entries.map((e) => e.handle);

let ana: Person;
let ben: Person;
let cara: Person;
let dov: Person;
let eve: Person;
beforeAll(async () => {
  [ana, ben, cara, dov, eve] = [await person("ana"), await person("ben"), await person("cara"), await person("dov"), await person("eve")];
  await burn(ana, 100, 0);
  await burn(ben, 300, 3);
  await burn(cara, 900, 60);
  await burn(eve, 5_000, 0);
  for (const friend of [ben, cara, dov]) await follow(ana, friend);
});

it("friends are you and the people you follow, and who hasn't posted comes last without a rank", async () => {
  const week = await board("scope=friends&range=week", ana);
  expect(names(week.entries)).toEqual([ben.handle, ana.handle, cara.handle, dov.handle]);
  expect(week.entries.map((e: { rank: number | null }) => e.rank)).toEqual([1, 2, null, null]);
  expect(week.entries[1]).toMatchObject({ totalTokens: 100, streak: 1, posts: 1, postedToday: true });
  expect(week.entries[2]).toMatchObject({ totalTokens: 0, posts: 0, lastBurnAt: null, postedToday: false });
  expect(week.me).toEqual({ handle: ana.handle, rank: 2, totalTokens: 100 });
  expect(names((await board("scope=friends&range=all", ana)).entries)).toEqual([cara.handle, ben.handle, ana.handle, dov.handle]);
});

it("following is one way, so someone who is followed doesn't see the follower", async () => {
  expect(names((await board("scope=friends&range=all", ben)).entries)).toEqual([ben.handle]);
});

it("everyone's ranks also say where you are, or that you are not in them", async () => {
  const day = await board("range=day", ana);
  expect(names(day.entries)).toEqual([eve.handle, ana.handle]);
  expect(day.me).toEqual({ handle: ana.handle, rank: 2, totalTokens: 100 });
  expect((await board("range=day", dov)).me).toEqual({ handle: dov.handle, rank: null, totalTokens: 0 });
  expect((await board("range=day")).me).toBeNull();
});

it("friends' ranks need a signed-in person, in the route and in the database", async () => {
  expect((await call(leaderboard, "GET", { path: "/?scope=friends" })).status).toBe(401);
  expect((await call(leaderboard, "GET", { as: "token-expired" as never, path: "/?scope=friends" })).status).toBe(401);
  const [can] = await sql(
    "select has_function_privilege('anon', 'public.friends_leaderboard(timestamptz)', 'execute') as anon, has_function_privilege('authenticated', 'public.friends_leaderboard(timestamptz)', 'execute') as member",
  );
  expect(can).toEqual({ anon: false, member: true });
});

it("a blocked friend is gone from your ranks", async () => {
  const [fay, gus] = [await person("fay"), await person("gus")];
  await follow(fay, gus);
  await call(block, "POST", { as: fay, body: { userId: gus.id } });
  expect(names((await board("scope=friends&range=all", fay)).entries)).toEqual([fay.handle]);
});

// The website's address opens the landing page for visitors and the portal for members.
it("opening the site signed in goes to the portal and keeps the renewed session", async () => {
  const claims = vi.fn();
  let failure: Error | null = null;
  vi.resetModules();
  vi.doMock("@supabase/ssr", () => ({
    createServerClient: (_url: string, _key: string, { cookies }: { cookies: { setAll(list: object[]): void } }) => ({
      auth: {
        getClaims: async () => {
          const signedIn = claims();
          if (failure && !signedIn) cookies.setAll([{ name: "sb-test-auth-token", value: "", options: { path: "/", maxAge: 0 } }]);
          if (signedIn) cookies.setAll([{ name: "sb-test-auth-token", value: "renewed", options: { path: "/" } }]);
          return { data: signedIn ? { claims: { sub: "1" } } : null, error: failure };
        },
      },
    }),
  }));
  const { proxy } = await import("@/proxy");
  const open = (path: string) => proxy(new NextRequest(`https://www.aitokenmaxxing.co${path}`, { headers: { host: "www.aitokenmaxxing.co", cookie: "sb-test-auth-token=mine" } }));

  claims.mockReturnValue(false);
  expect((await open("/")).headers.get("location")).toBeNull();
  claims.mockReturnValue(true);
  const home = await open("/");
  expect([home.status, home.headers.get("location")]).toEqual([307, "https://www.aitokenmaxxing.co/profile"]);
  expect(home.headers.get("set-cookie")).toContain("sb-test-auth-token=renewed");
  expect(home.headers.get("cache-control")).toContain("no-store");
  // The website's other pages open inside the portal, at the same address. The portal's own are left alone.
  const guide = await open("/guides/what-is-tokenmaxxing?a=1");
  expect(guide.headers.get("x-middleware-rewrite")).toBe("https://www.aitokenmaxxing.co/in/guides/what-is-tokenmaxxing?a=1");
  expect(guide.headers.get("set-cookie")).toContain("sb-test-auth-token=renewed");
  expect(guide.headers.get("cache-control")).toContain("no-store");
  expect((await open("/feed")).headers.get("x-middleware-rewrite")).toBeNull();
  claims.mockReturnValue(false);
  expect((await open("/guides")).headers.get("x-middleware-rewrite")).toBeNull();
  // A session that can't be checked right now: the portal decides, not the website's nav.
  for (const error of [new AuthRetryableFetchError("down", 503), new AuthApiError("busy", 429, undefined)]) {
    failure = error;
    const busy = await open("/");
    expect([busy.headers.get("location"), busy.headers.get("set-cookie")]).toEqual(["https://www.aitokenmaxxing.co/profile", null]);
    expect((await open("/guides")).headers.get("x-middleware-request-cookie")).toBe("sb-test-auth-token=mine");
  }
  // Renewed, and only then out of reach: the new session is kept, since the old one is used up.
  claims.mockReturnValue(true);
  failure = new AuthRetryableFetchError("down", 503);
  expect((await open("/")).headers.get("set-cookie")).toContain("sb-test-auth-token=renewed");
  claims.mockReturnValue(false);
  failure = new AuthApiError("no such session", 403, undefined);
  expect((await open("/")).headers.get("location")).toBeNull();
  vi.doUnmock("@supabase/ssr");
});

it("every page of the website but the landing page has a copy in the portal", () => {
  const pages = readdirSync("app/(site)", { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith("page.tsx") && f !== "page.tsx");
  expect(pages.map((f) => f.replace("/page.tsx", "")).sort()).toEqual([...SITE_PAGES]);
  expect(sitePage("/tools/codex")).toEqual({ page: "tools/[slug]", slug: "codex" });
  expect([sitePage("/"), sitePage("/feed"), sitePage("/tools/codex/more"), sitePage("/terms/x")]).toEqual([null, null, null, null]);
});

it("says how far the next person is, also below the end of the list", () => {
  const one = (rank: number, totalTokens: number) => ({ rank, handle: `p${rank}`, displayName: `P${rank}`, avatar: "", totalTokens, posts: 1, lastBurnAt: null, streak: 0 });
  const say = (rank: number, totalTokens: number, entries = [one(1, 900), one(2, 500), one(3, 500)]) =>
    nextStep({ range: "week", entries, me: { handle: `p${rank}`, rank, totalTokens } } as Board, "week", "everyone");
  expect(say(1, 900)).toBe("400 ahead of P2.");
  expect(say(2, 500)).toBe("401 more puts you ahead of P1.");
  expect(say(3, 500)).toBe("As many as P2.");
  expect(say(101, 20)).toBe("481 more puts you in the top 3.");
  expect(say(101, 500)).toBe("1 more puts you in the top 3."); // as many as the third, who keeps the place
  expect(say(2, 1000, [one(1, 2049), one(2, 1000)])).toBe("1.1K more puts you ahead of P1.");
  expect(say(1, 900, [one(1, 900)])).toBe("Nobody else has synced in the last 7 days.");
  expect(nextStep({ range: "week", entries: [], me: { handle: "x", rank: null, totalTokens: 0 } }, "week", "friends")).toBeNull();
});

it("a year and more of synced days all count", async () => {
  const hal = await person("hal");
  await sql(
    `insert into public.burns (user_id, tokens, cost, model, image_url, source, usage_day)
     select $1, 10, 1, 'Codex', 'https://example.com/a.png', 'sync', current_date - n from generate_series(1, 1100) n`,
    [hal.id],
  );
  const days = await usageDays(hal.id);
  expect(days).toHaveLength(1100);
  expect(days[0].day < days[1].day).toBe(true);
});

const day = (date: string, tokens: number, more: Partial<UsageDay> = {}): UsageDay => ({ day: date, tokens, cost: tokens / 100, cacheShare: null, sessions: 1, tools: [], models: [], ...more });

it("adds up a stretch of days, and compares it only when the one before was synced too", () => {
  const days = [day("2026-12-13", 50), day("2026-12-19", 100), day("2026-12-25", 200, { cacheShare: 0.5 }), day("2026-12-26", 300), day("2026-12-27", 0)];
  const week = summarize(days, "2026-12-27", 7);
  expect(week).toMatchObject({ tokens: 500, cost: 5, sessions: 2, activeDays: 2, length: 7, longestRun: 2, best: { day: "2026-12-26", tokens: 300 } });
  expect(week.change).toBeCloseTo(500 / 100 - 1); // Dec 14 to 20
  expect(week.cached).toBe(0.5); // the only day that says
  expect(week.bars.map((b) => b.tokens)).toEqual([0, 0, 0, 0, 200, 300, 0]);
  expect(summarize(days.slice(1), "2026-12-27", 7).change).toBeNull();
  expect(summarize(days, "2026-12-27", null)).toMatchObject({ tokens: 650, length: 15, change: null });
  expect(summarize([], "2026-12-27", 7)).toMatchObject({ tokens: 0, activeDays: 0, best: null, cached: null });
});

it("counts a day that has only begun further east, and shows a long time in weeks", () => {
  const east = summarize([day("2026-12-28", 70)], "2026-12-27", 7);
  expect([east.tokens, east.bars.at(-1), east.bars.length]).toEqual([70, { from: "2026-12-28", to: "2026-12-28", tokens: 70 }, 7]);
  const shares = [0.9, 0.1, 0.5].map((cacheShare, i) => day(`2026-12-2${i}`, 10 ** i, { cacheShare }));
  expect(summarize(shares, "2026-12-24", 7).cached).toBe(0.5); // the middle day, however big the others are
  expect(summarize(shares.slice(0, 2), "2026-12-24", 7).cached).toBe(0.5);
  const long = summarize([day("2026-10-01", 10), day("2026-12-27", 20)], "2026-12-27", null);
  expect(long.bars.at(-1)).toEqual({ from: "2026-12-21", to: "2026-12-27", tokens: 20 });
  expect(long.bars.reduce((n, b) => n + b.tokens, 0)).toBe(30);
});

it("a public profile counts a day that has only begun further east", () => {
  const sync = (date: string, tokens: number) => ({ day: date, tokens, cost: 0, cacheShare: null, sessions: 1, tools: [], models: [] });
  expect(buildInsights([sync("2026-12-21", 5), sync("2026-12-22", 10), sync("2026-12-28", 20)], "2026-12-27")).toMatchObject({ last7: 30, activeDays: 3 });
});

it("puts models past the first five together", () => {
  const models = Array.from({ length: 8 }, (_, i) => ({ name: `M${i}`, tokens: 10 * (8 - i), cost: 1 }));
  const rows = summarize([day("2026-12-27", 360, { models })], "2026-12-27", 7).models;
  expect(rows.map((r) => r.name)).toEqual(["M0", "M1", "M2", "M3", "M4", "Other models"]);
  expect(rows.reduce((n, r) => n + r.share, 0)).toBeCloseTo(1);
  expect(rows.at(-1)).toMatchObject({ tokens: 60 });
});

it("a day lists its six biggest models, and the rest still counts", () => {
  const models = Array.from({ length: 6 }, (_, i) => ({ name: `M${i}`, tokens: 100, cost: 1 }));
  const rows = summarize([day("2026-12-27", 700, { models, cost: 9 })], "2026-12-27", 7).models;
  expect(rows).toHaveLength(6);
  expect(rows[0].share).toBeCloseTo(1 / 7);
  expect(rows.at(-1)).toEqual({ name: "Other models", tokens: 200, cost: 4, share: 200 / 700 });
  expect(summarize([day("2026-12-27", 700)], "2026-12-27", 7).models).toEqual([]);
});

it("names the busiest weekday once there are two weeks to go by", () => {
  const days = Array.from({ length: 14 }, (_, i) => day(`2026-12-${14 + i}`, i % 7 === 1 ? 700 : 100)); // Dec 14 is a Monday
  expect(weekdays(days)!.map((d) => d.tokens)).toEqual([100, 700, 100, 100, 100, 100, 100]);
  expect(weekdays(days.slice(1))).toBeNull();
});
