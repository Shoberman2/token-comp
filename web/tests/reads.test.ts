import { beforeAll, describe, expect, it } from "vitest";
import { POST as block } from "@/app/api/blocks/route";
import { GET as readBurn } from "@/app/api/burns/[id]/route";
import { GET as burns } from "@/app/api/burns/route";
import { GET as discover } from "@/app/api/discover/route";
import { GET as feed } from "@/app/api/feed/route";
import { GET as leaderboard } from "@/app/api/leaderboard/route";
import { GET as me } from "@/app/api/me/route";
import { GET as models } from "@/app/api/models/route";
import { GET as profile } from "@/app/api/profile/route";
import { GET as stats } from "@/app/api/stats/route";
import { GET as usage } from "@/app/api/usage/route";
import { GET as users } from "@/app/api/users/route";
import { burn, call, follow, person, sql, startSupabase, type Person } from "./support/supabase";

startSupabase();

let ana: Person;
let ben: Person;
let eve: Person;
let anasPost: string;
let evesPost: string;
beforeAll(async () => {
  [ana, ben, eve] = [await person("ana"), await person("ben"), await person("eve")];
  await follow(ana, ben);
  anasPost = await burn(ana, 3_000_000);
  await burn(ben, 1_000_000, 1);
  await burn(ben, 1_000_000);
  evesPost = await burn(eve, 9_000_000, 10);
});

const LISTS = { burns, discover, feed, leaderboard, me, profile, users };

describe("what everybody may read", () => {
  it("never carries an email address, an invite code or a database error", async () => {
    for (const [name, route] of Object.entries({ ...LISTS, stats, models })) {
      for (const as of [undefined, ben]) {
        const answer = await call(route, "GET", { as, path: `/?handle=${ana.handle}` });
        expect(answer.status, name).toBe(200);
        expect(answer.text, name).not.toMatch(/@example\.com|join_?code"|password/i);
        for (const { joinCode } of [ana, eve]) expect(answer.text, name).not.toContain(joinCode);
      }
    }
  });

  it("an expired session is an error, not an anonymous answer", async () => {
    for (const [name, route] of Object.entries({ ...LISTS, usage })) {
      expect((await call(route, "GET", { as: "token-expired" })).status, name).toBe(401);
    }
    expect((await call(readBurn, "GET", { as: "token-expired", params: { id: anasPost } })).status).toBe(401);
  });

  it("one post, or a clear answer that there is none", async () => {
    expect((await call(readBurn, "GET", { params: { id: anasPost } })).body.burn).toMatchObject({ id: anasPost, handle: ana.handle, tokens: 3_000_000, cost: 1.5 });
    // The second one is a share link that lost its last characters on the way.
    for (const id of ["00000000-0000-4000-8000-000000000000", anasPost.slice(0, 32), "none"]) {
      expect((await call(readBurn, "GET", { params: { id } })).status, id).toBe(404);
    }
  });

  it("totals, ranks and names add up", async () => {
    expect((await call(stats, "GET")).body).toEqual({ burned: 14_000_000, posts: 4, burners: 3 });
    const board = async (range: string) => (await call(leaderboard, "GET", { path: `/?range=${range}` })).body;
    expect((await board("all")).entries.map((e: { handle: string; rank: number }) => [e.rank, e.handle])).toEqual([[1, eve.handle], [2, ana.handle], [3, ben.handle]]);
    expect((await board("week")).entries.map((e: { handle: string }) => e.handle)).toEqual([ana.handle, ben.handle]);
    expect((await board("nonsense")).range).toBe("day");
    expect((await call(me, "GET", { as: ben })).body).toMatchObject({ handle: ben.handle, streak: 2, postedToday: true, posts: 2, totalTokens: 2_000_000 });
    expect((await call(me, "GET")).body).toMatchObject({ handle: "", posts: 0 });
    expect((await call(models, "GET")).body.models).toContain("Claude Code");
    expect((await call(users, "GET", { path: `/?q=${eve.handle}` })).body.users.map((u: { handle: string }) => u.handle)).toEqual([eve.handle]);
  });

  it("the feed is you and who you follow; suggestions are everybody else", async () => {
    const mine = (await call(feed, "GET", { as: ana })).body;
    expect(new Set(mine.burns.map((b: { handle: string }) => b.handle))).toEqual(new Set([ana.handle, ben.handle]));
    expect(mine).toMatchObject({ discover: false, viewerId: ana.id });
    expect((await call(discover, "GET", { as: ana })).body.suggestions.map((s: { handle: string }) => s.handle)).toEqual([eve.handle]);
  });

  it("a search cannot add its own filter", async () => {
    const answer = await call(users, "GET", { path: `/?q=${encodeURIComponent("x%,id.neq.0),or=(handle.ilike.*")}` });
    expect(answer.body).toEqual({ users: [] });
  });
});

describe("your own usage", () => {
  it("shows synced days to their owner only", async () => {
    await sql(`insert into public.burns (user_id, tokens, cost, image_url, source, usage_day, breakdown)
      values ($1, 700, 2, 'https://example.com/card', 'sync', current_date, $2)`, [ana.id, { tools: [{ name: "Codex", tokens: 700 }], models: "broken", cacheShare: 7, sessions: 2 }]);
    const own = await call(usage, "GET", { as: ana });
    expect(own.body.days).toEqual([expect.objectContaining({ tokens: 700, cost: 2, tools: [{ name: "Codex", tokens: 700 }], models: [], cacheShare: null, sessions: 2, computers: 1 })]);
    expect((await call(usage, "GET", { as: ben })).body.days).toEqual([]);
    expect((await call(usage, "GET")).status).toBe(401);
    await sql("delete from public.burns where source = 'sync'");
  });
});

// These change what the people above can see, so they come last.
describe("hidden people and posts", () => {
  it("someone you blocked is gone from everything you read, and only for you", async () => {
    await call(block, "POST", { as: ana, body: { userId: eve.id } });
    for (const [name, route] of Object.entries({ burns, discover, leaderboard, users })) {
      expect((await call(route, "GET", { as: ana, path: "/?range=all" })).text, name).not.toContain(eve.handle);
      expect((await call(route, "GET", { as: ben, path: "/?range=all" })).text, name).toContain(eve.handle);
    }
    expect((await call(profile, "GET", { as: ana, path: `/?handle=${eve.handle}` })).status).toBe(404);
    expect((await call(readBurn, "GET", { as: ana, params: { id: evesPost } })).status).toBe(404);
  });

  it("a post three people reported is gone for everybody", async () => {
    for (const reporter of [ana, ben]) {
      await sql("insert into public.reports (reporter_id, burn_id, reason) values ($1, $2, 'Spam')", [reporter.id, evesPost]);
    }
    expect((await call(readBurn, "GET", { params: { id: evesPost } })).status).toBe(200);
    await sql("insert into public.reports (reporter_id, burn_id, reason) values ($1, $2, 'Spam')", [(await person("third")).id, evesPost]);
    for (const as of [undefined, ben, eve]) {
      expect((await call(readBurn, "GET", { as, params: { id: evesPost } })).status).toBe(404);
    }
    expect((await call(stats, "GET")).body.posts).toBe(3);
  });
});
