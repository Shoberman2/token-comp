import { beforeAll, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET as leaderboard } from "@/app/api/leaderboard/route";
import { POST as block } from "@/app/api/blocks/route";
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
  expect(week.entries[1]).toMatchObject({ totalTokens: 100, streak: 1, postedToday: true });
  expect(week.entries[2]).toMatchObject({ totalTokens: 0, postedToday: false });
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
  vi.resetModules();
  vi.doMock("@supabase/ssr", () => ({
    createServerClient: (_url: string, _key: string, { cookies }: { cookies: { setAll(list: object[]): void } }) => ({
      auth: {
        getClaims: async () => {
          const signedIn = claims();
          if (signedIn) cookies.setAll([{ name: "sb-test-auth-token", value: "renewed", options: { path: "/" } }]);
          return { data: signedIn ? { claims: { sub: "1" } } : null };
        },
      },
    }),
  }));
  const { proxy } = await import("@/proxy");
  const open = (path: string) => proxy(new NextRequest(`https://www.aitokenmaxxing.co${path}`, { headers: { host: "www.aitokenmaxxing.co" } }));

  claims.mockReturnValue(false);
  expect((await open("/")).headers.get("location")).toBeNull();
  claims.mockReturnValue(true);
  const home = await open("/");
  expect([home.status, home.headers.get("location")]).toEqual([307, "https://www.aitokenmaxxing.co/profile"]);
  expect(home.headers.get("set-cookie")).toContain("sb-test-auth-token=renewed");
  expect(home.headers.get("cache-control")).toContain("no-store");
  expect((await open("/guides")).headers.get("location")).toBeNull();
  vi.doUnmock("@supabase/ssr");
});

const day = (date: string, tokens: number, more: Partial<UsageDay> = {}): UsageDay => ({ day: date, tokens, cost: tokens / 100, cacheShare: null, sessions: 1, tools: [], models: [], ...more });

it("adds up a stretch of days, and compares it only when the one before was synced too", () => {
  const days = [day("2026-12-13", 50), day("2026-12-19", 100), day("2026-12-25", 200, { cacheShare: 0.5 }), day("2026-12-26", 300), day("2026-12-27", 0)];
  const week = summarize(days, "2026-12-27", 7);
  expect(week).toMatchObject({ tokens: 500, cost: 5, sessions: 2, activeDays: 2, length: 7, longestRun: 2, best: { day: "2026-12-26", tokens: 300 } });
  expect(week.change).toBeCloseTo(500 / 100 - 1); // Dec 14 to 20
  expect(week.repeated).toBe(250); // the days that say are taken for all of them
  expect(week.bars.map((b) => b.tokens)).toEqual([0, 0, 0, 0, 200, 300, 0]);
  expect(summarize(days.slice(1), "2026-12-27", 7).change).toBeNull();
  expect(summarize(days, "2026-12-27", null)).toMatchObject({ tokens: 650, length: 15, change: null });
  expect(summarize([], "2026-12-27", 7)).toMatchObject({ tokens: 0, activeDays: 0, best: null, repeated: null });
});

it("counts a day that has only begun further east, and shows a long time in weeks", () => {
  const east = summarize([day("2026-12-28", 70)], "2026-12-27", 7);
  expect([east.tokens, east.bars.at(-1)]).toEqual([70, { from: "2026-12-28", to: "2026-12-28", tokens: 70 }]);
  const long = summarize([day("2026-10-01", 10), day("2026-12-27", 20)], "2026-12-27", null);
  expect(long.bars.at(-1)).toEqual({ from: "2026-12-21", to: "2026-12-27", tokens: 20 });
  expect(long.bars.reduce((n, b) => n + b.tokens, 0)).toBe(30);
});

it("puts models past the first five together", () => {
  const models = Array.from({ length: 8 }, (_, i) => ({ name: `M${i}`, tokens: 10 * (8 - i), cost: 1 }));
  const rows = summarize([day("2026-12-27", 360, { models })], "2026-12-27", 7).models;
  expect(rows.map((r) => r.name)).toEqual(["M0", "M1", "M2", "M3", "M4", "3 other models"]);
  expect(rows.reduce((n, r) => n + r.share, 0)).toBeCloseTo(1);
  expect(rows.at(-1)).toMatchObject({ tokens: 60, cost: 3 });
});

it("names the busiest weekday once there are two weeks to go by", () => {
  const days = Array.from({ length: 14 }, (_, i) => day(`2026-12-${14 + i}`, i % 7 === 1 ? 700 : 100)); // Dec 14 is a Monday
  expect(weekdays(days)!.map((d) => d.tokens)).toEqual([100, 700, 100, 100, 100, 100, 100]);
  expect(weekdays(days.slice(1))).toBeNull();
});
