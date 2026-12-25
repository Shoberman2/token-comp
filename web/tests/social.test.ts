import { describe, expect, it, vi } from "vitest";
import { DELETE as unblock, GET as blocked, POST as block } from "@/app/api/blocks/route";
import { GET as friends, POST as setFollow } from "@/app/api/follow/route";
import { POST as befriend } from "@/app/api/friends/route";
import { GET as nudges, POST as nudge } from "@/app/api/nudges/route";
import { DELETE as leave, PATCH as changeOrg } from "@/app/api/orgs/[slug]/route";
import { POST as join } from "@/app/api/orgs/join/route";
import { GET as myOrgs, POST as createOrg } from "@/app/api/orgs/route";
import { POST as report } from "@/app/api/reports/route";
import { burn, call, follow, person, sql, startSupabase, type Person } from "./support/supabase";

startSupabase();

const follows = async (from: Person, to: Person) =>
  (await sql("select 1 from public.follows where follower_id = $1 and following_id = $2", [from.id, to.id])).length === 1;

it("every change needs a signed-in person", async () => {
  const [ana, ben] = [await person("ana"), await person("ben")];
  const post = await burn(ben);
  const slug = { slug: "nothing" };
  const changes = [
    [setFollow, "POST", { following: ben.handle }], [befriend, "POST", { code: ben.joinCode }], [nudge, "POST", { handle: ben.handle }],
    [block, "POST", { userId: ben.id }], [unblock, "DELETE", { userId: ben.id }], [report, "POST", { burnId: post, reason: "Spam" }],
    [createOrg, "POST", { name: "Org" }], [join, "POST", { code: "x" }], [changeOrg, "PATCH", { visibility: "private" }], [leave, "DELETE", {}],
  ] as const;
  for (const as of [undefined, "token-expired", `token-${"0".repeat(8)}-0000-0000-0000-000000000000`]) {
    for (const [route, method, body] of changes) {
      expect((await call(route as never, method, { as, body, params: slug })).status).toBe(401);
    }
  }
  expect(await follows(ana, ben)).toBe(false);
  expect(await sql("select 1 from public.reports union all select 1 from public.blocks union all select 1 from public.nudges union all select 1 from public.organizations")).toEqual([]);
});

describe("following", () => {
  it("follows and unfollows as yourself, also twice", async () => {
    const [ana, ben] = [await person("ana"), await person("ben")];
    const send = (on?: boolean) => call(setFollow, "POST", { as: ana, body: { following: `@${ben.handle}`, on, follower: ben.handle } });
    expect((await send()).body).toEqual({ ok: true, following: true });
    expect((await send(true)).status).toBe(200);
    expect([await follows(ana, ben), await follows(ben, ana)]).toEqual([true, false]);
    expect((await send(false)).body).toEqual({ ok: true, following: false });
    expect(await follows(ana, ben)).toBe(false);
  });

  it("lists who you follow and who follows you, also people who never posted, and only for you", async () => {
    const [ana, ben, cara] = [await person("ana"), await person("ben"), await person("cara")];
    await follow(ana, ben);
    await follow(cara, ana);
    const mine = await call(friends, "GET", { as: ana });
    expect(mine.body.following.map((p: { handle: string }) => p.handle)).toEqual([ben.handle]);
    expect(mine.body.followers.map((p: { handle: string }) => p.handle)).toEqual([cara.handle]);
    expect(Object.keys(mine.body.following[0]).sort()).toEqual(["avatarUrl", "displayName", "handle"]);
    expect(mine.body.viewerId).toBe(ana.id);
    expect((await call(friends, "GET", { as: ben })).body.following).toEqual([]);
    expect((await call(friends, "GET", { as: "token-expired" })).status).toBe(401);
  });

  it("answers a missing or unknown person with an error, not a crash", async () => {
    const ana = await person("ana");
    expect((await call(setFollow, "POST", { as: ana, body: {} })).status).toBe(400);
    expect((await call(setFollow, "POST", { as: ana, body: { following: "nobody_here" } })).status).toBe(404);
  });

  it("follows the person who had the handle, also when they change it and somebody else takes it meanwhile", async () => {
    const [ana, ben, cara] = [await person("ana"), await person("ben"), await person("cara")];
    const { fetch } = globalThis;
    let renamed = false;
    vi.stubGlobal("fetch", async (...request: Parameters<typeof fetch>) => {
      const response = await fetch(...request);
      if (!renamed && String(request[0]).includes(ben.handle)) {
        renamed = true;
        await sql("update public.profiles set handle = $2 where id = $1", [ben.id, `${ben.handle}_new`]);
        await sql("update public.profiles set handle = $2 where id = $1", [cara.id, ben.handle]);
      }
      return response;
    });
    const { status } = await call(setFollow, "POST", { as: ana, body: { following: ben.handle } });
    vi.stubGlobal("fetch", fetch);
    expect([renamed, status]).toEqual([true, 200]);
    expect([await follows(ana, ben), await follows(ana, cara)]).toEqual([true, false]);
  });

  it("an invite code makes both follow each other", async () => {
    const [ana, ben] = [await person("ana"), await person("ben")];
    const answer = await call(befriend, "POST", { as: ana, body: { code: ben.joinCode } });
    expect(answer.body).toEqual({ friend: { handle: ben.handle, displayName: "ben" } });
    expect([await follows(ana, ben), await follows(ben, ana)]).toEqual([true, true]);
    for (const code of ["", "wrong", ana.joinCode]) {
      expect((await call(befriend, "POST", { as: ana, body: { code } })).status).toBe(400);
    }
  });
});

describe("nudges", () => {
  it("reach someone you follow, once a day, and only they see it", async () => {
    const [ana, ben, eve] = [await person("ana"), await person("ben"), await person("eve")];
    await follow(ana, ben);
    const send = (handle: string) => call(nudge, "POST", { as: ana, body: { handle } });
    expect((await send(ben.handle)).body).toEqual({ ok: true });
    expect((await send(ben.handle)).body).toEqual({ ok: true, already: true });
    expect((await call(nudges, "GET", { as: ben })).body).toEqual({ nudges: [{ handle: ana.handle, displayName: "ana" }] });
    expect((await call(nudges, "GET", { as: eve })).body).toEqual({ nudges: [] });
    expect((await call(nudges, "GET")).body).toEqual({ nudges: [] });
    expect((await send(eve.handle)).status).toBe(403);
    expect((await send("nobody_here")).status).toBe(404);
    expect((await send("")).status).toBe(400);
  });
});

describe("blocking", () => {
  it("lists only your own blocks, and can be undone", async () => {
    const [ana, ben] = [await person("ana"), await person("ben")];
    expect((await call(block, "POST", { as: ana, body: { userId: ben.id } })).body).toEqual({ ok: true });
    expect((await call(block, "POST", { as: ana, body: { userId: ben.id } })).status).toBe(200);
    expect((await call(blocked, "GET", { as: ana })).body).toEqual({ blocks: [{ id: ben.id, handle: ben.handle, displayName: "ben" }] });
    expect((await call(blocked, "GET", { as: ben })).body).toEqual({ blocks: [] });
    expect((await call(blocked, "GET")).status).toBe(401);
    await call(unblock, "DELETE", { as: ben, body: { userId: ben.id } });
    expect((await call(unblock, "DELETE", { as: ana, body: { userId: ben.id } })).body).toEqual({ ok: true });
    expect((await call(blocked, "GET", { as: ana })).body).toEqual({ blocks: [] });
  });

  it("refuses yourself, broken ids and people who do not exist", async () => {
    const ana = await person("ana");
    const send = async (body: unknown) => (await call(block, "POST", { as: ana, body })).status;
    expect(await send({ userId: ana.id })).toBe(400);
    expect(await send({ userId: "1; drop table blocks" })).toBe(400);
    expect(await send("not json")).toBe(400);
    expect(await send({ userId: "00000000-0000-4000-8000-000000000000" })).toBe(404);
  });
});

describe("reporting", () => {
  it("takes one report per person, and nobody else can read it", async () => {
    const [ana, ben] = [await person("ana"), await person("ben")];
    const post = await burn(ben);
    for (let i = 0; i < 2; i += 1) {
      expect((await call(report, "POST", { as: ana, body: { burnId: post, reason: " Spam " } })).body).toEqual({ ok: true });
    }
    expect((await call(report, "POST", { as: ana, body: { userId: ben.id, reason: "Rude" } })).status).toBe(200);
    expect(await sql("select reason from public.reports where reporter_id = $1 order by reason", [ana.id])).toEqual([{ reason: "Rude" }, { reason: "Spam" }]);
  });

  it("refuses your own posts, unknown posts and incomplete reports", async () => {
    const [ana, ben] = [await person("ana"), await person("ben")];
    const [own, post] = [await burn(ana), await burn(ben)];
    const send = async (body: unknown) => (await call(report, "POST", { as: ana, body })).status;
    expect(await send({ burnId: own, reason: "Mine" })).toBe(404);
    expect(await send({ burnId: "00000000-0000-4000-8000-000000000000", reason: "Gone" })).toBe(404);
    expect(await send({ userId: ana.id, reason: "Me" })).toBe(400);
    expect(await send({ burnId: post, userId: ben.id, reason: "Both" })).toBe(400);
    expect(await send({ burnId: post })).toBe(400);
    expect(await send({ burnId: post, reason: "x".repeat(501) })).toBe(400);
    expect(await send("not json")).toBe(400);
  });
});

describe("organizations", () => {
  const create = async (as: Person, name: string, visibility = "private") => (await call(createOrg, "POST", { as, body: { name, visibility } })).body.org;

  it("are created with their maker as owner", async () => {
    const ana = await person("ana");
    const org = await create(ana, "  Night Shift!  ");
    expect(org).toMatchObject({ name: "Night Shift!", slug: "night-shift", visibility: "private" });
    expect((await create(ana, "Night Shift")).slug).toMatch(/^night-shift-\w{4}$/);
    expect((await call(myOrgs, "GET", { as: ana })).body.orgs).toContainEqual({ role: "owner", id: org.id, name: "Night Shift!", slug: "night-shift", visibility: "private", joinCode: org.join_code });
    expect((await call(createOrg, "POST", { as: ana, body: { name: " " } })).status).toBe(400);
    expect((await call(myOrgs, "GET")).body).toEqual({ orgs: [] });
  });

  it("let people in with the code only, and out again", async () => {
    const [ana, ben, eve] = [await person("ana"), await person("ben"), await person("eve")];
    const org = await create(ana, "Private Club");
    expect((await call(join, "POST", { as: eve, body: { code: "wrong" } })).status).toBe(400);
    expect((await call(join, "POST", { as: eve, body: {} })).status).toBe(400);
    expect((await call(join, "POST", { as: ben, body: { code: org.join_code } })).status).toBe(200);
    expect((await call(myOrgs, "GET", { as: ben })).body.orgs).toMatchObject([{ role: "member", slug: org.slug }]);
    expect((await call(myOrgs, "GET", { as: eve })).body).toEqual({ orgs: [] });

    const params = { slug: org.slug };
    expect((await call(leave, "DELETE", { as: eve, params })).status).toBe(404); // a private group looks like none at all
    expect((await call(leave, "DELETE", { as: ben, params })).body).toEqual({ ok: true });
    expect(await sql("select user_id from public.organization_members where org_id = $1", [org.id])).toEqual([{ user_id: ana.id }]);
  });

  it("only the owner opens or closes one", async () => {
    const [ana, ben, eve] = [await person("ana"), await person("ben"), await person("eve")];
    const org = await create(ana, "Owned", "public");
    await call(join, "POST", { as: ben, body: { code: org.join_code } });
    const change = (as: Person, visibility: string) => call(changeOrg, "PATCH", { as, params: { slug: org.slug }, body: { visibility } });
    for (const as of [ben, eve]) expect((await change(as, "private")).status).toBe(403);
    expect((await change(ana, "private")).body).toEqual({ org: { slug: org.slug, visibility: "private" } });
  });
});
