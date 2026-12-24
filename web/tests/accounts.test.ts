import { describe, expect, it } from "vitest";
import { DELETE as deleteAccount } from "@/app/api/account/route";
import { POST as mobile } from "@/app/api/auth/mobile/route";
import { POST as avatar } from "@/app/api/avatar/route";
import { GET as readBurn } from "@/app/api/burns/[id]/route";
import { POST as postBurn } from "@/app/api/burns/route";
import { POST as claim } from "@/app/api/claim/route";
import { GET as readProfile, PATCH as editProfile } from "@/app/api/profile/route";
import { burn, call, follow, form, image, person, sql, startSupabase } from "./support/supabase";

startSupabase();

const stored = async (id: string) => (await sql("select * from public.profiles where id = $1", [id]))[0];
const files = (id: string) => sql<{ name: string }>("select name from storage.objects where name like $1 order by name", [`${id}/%`]);

describe("profile", () => {
  it("shows a private invite code to its owner only", async () => {
    const [ana, ben] = [await person("ana"), await person("ben")];
    const own = await call(readProfile, "GET", { as: ana });
    expect(own.body).toMatchObject({ isSelf: true, profile: { handle: ana.handle, joinCode: ana.joinCode } });
    for (const as of [ben, undefined]) {
      const seen = await call(readProfile, "GET", { as, path: `/?handle=${ana.handle}` });
      expect(seen.body).toMatchObject({ isSelf: false, profile: { handle: ana.handle } });
      expect(seen.text).not.toContain(ana.joinCode);
      expect(seen.text).not.toContain("@example.com");
    }
  });

  it("answers visitors, expired sessions and unknown names clearly", async () => {
    expect((await call(readProfile, "GET")).body).toMatchObject({ profile: null, requiresAuth: true });
    expect((await call(readProfile, "GET", { as: "token-expired" })).status).toBe(401);
    expect((await call(readProfile, "GET", { path: "/?handle=nobody_here" })).status).toBe(404);
  });

  it("changes your own profile and nobody else's", async () => {
    const [ana, ben] = [await person("ana"), await person("ben")];
    const before = await stored(ben.id);
    const answer = await call(editProfile, "PATCH", { as: ana, body: { id: ben.id, userId: ben.id, handle: ana.handle, displayName: "Ana", bio: "Hi", website: "javascript:alert(1)" } });
    expect(answer.status).toBe(200);
    expect(await stored(ana.id)).toMatchObject({ display_name: "Ana", bio: "Hi" });
    expect(answer.text).not.toContain("javascript:alert");
    expect(await stored(ben.id)).toEqual(before);
  });

  it("refuses bad names, a taken handle and visitors", async () => {
    const [ana, ben] = [await person("ana"), await person("ben")];
    const edit = async (body: unknown, as: typeof ana | undefined = ana) => (await call(editProfile, "PATCH", { as, body })).status;
    expect((await call(editProfile, "PATCH", { body: { handle: "ana", displayName: "Ana" } })).status).toBe(401);
    expect(await edit({ handle: "ab", displayName: "Ana" })).toBe(400);
    expect(await edit({ handle: ana.handle, displayName: " " })).toBe(400);
    expect(await edit({ handle: ana.handle, displayName: "shit" })).toBe(400);
    expect(await edit("not json")).toBe(400);
    expect(await edit({ handle: ben.handle, displayName: "Ana" })).toBe(409);
    expect(await stored(ana.id)).toMatchObject({ handle: ana.handle, display_name: "ana" });
  });
});

describe("claiming a handle", () => {
  it("needs a signed-in person and a handle", async () => {
    const ana = await person("ana");
    expect((await call(claim, "POST", { body: { handle: "ana" } })).status).toBe(401);
    expect((await call(claim, "POST", { as: ana, body: {} })).status).toBe(400);
  });

  it("changes the name and keeps the rest of the profile", async () => {
    const ana = await person("ana");
    await sql("update public.profiles set bio = 'My bio', company = 'Mine', avatar_url = 'https://example.com/a.png', website = 'https://example.com/', default_model = 'GPT-5' where id = $1", [ana.id]);
    const answer = await call(claim, "POST", { as: ana, body: { handle: `${ana.handle}x`, displayName: "Ana" } });
    expect(answer.status).toBe(200);
    expect(await stored(ana.id)).toMatchObject({ handle: `${ana.handle}x`, display_name: "Ana", bio: "My bio", company: "Mine", avatar_url: "https://example.com/a.png", website: "https://example.com/", default_model: "GPT-5" });
  });

  it("answers a taken or too short handle with an error, not a crash", async () => {
    const [ana, ben] = [await person("ana"), await person("ben")];
    expect((await call(claim, "POST", { as: ana, body: { handle: ben.handle } })).status).toBe(409);
    expect((await call(claim, "POST", { as: ana, body: { handle: "ab" } })).status).toBe(400);
  });
});

describe("avatar", () => {
  it("stores one picture in the person's own folder", async () => {
    const ana = await person("ana");
    for (let i = 0; i < 2; i += 1) {
      const answer = await call(avatar, "POST", { as: ana, body: form({ image: image() }) });
      expect(answer.status).toBe(200);
      expect(answer.body.avatarUrl).toContain(`/avatars/${ana.id}/avatar.png`);
    }
    expect(await files(ana.id)).toEqual([{ name: `${ana.id}/avatar.png` }]);
  });

  it("refuses visitors, other file types, large files and missing files", async () => {
    const ana = await person("ana");
    const send = async (file?: File) => (await call(avatar, "POST", { as: ana, body: form(file ? { image: file } : {}) })).status;
    expect((await call(avatar, "POST", { body: form({ image: image() }) })).status).toBe(401);
    expect(await send(image("image/svg+xml"))).toBe(415);
    expect(await send(image("image/png", 5 * 1024 * 1024 + 1))).toBe(413);
    expect(await send(image("image/png", 0))).toBe(400);
    expect(await send()).toBe(400);
    expect((await call(avatar, "POST", { as: ana, body: { image: "text" } })).status).toBe(400);
    expect(await files(ana.id)).toEqual([]);
  });
});

describe("posting a day with a screenshot", () => {
  it("belongs to the person who posted it", async () => {
    const [ana, ben] = [await person("ana"), await person("ben")];
    const answer = await call(postBurn, "POST", { as: ana, body: form({ image: image(), tokens: "2000000", cost: "3.5", model: "GPT-5", caption: "Big day", userId: ben.id, source: "sync" }) });
    expect(answer.status).toBe(201);
    expect(answer.body.burn).toMatchObject({ handle: ana.handle, tokens: 2_000_000, cost: 3.5, model: "GPT-5", caption: "Big day" });
    expect(await sql("select user_id, source from public.burns where id = $1", [answer.body.burn.id])).toEqual([{ user_id: ana.id, source: "screenshot" }]);
    expect((await files(ana.id)).length).toBe(1);
    expect((await call(readBurn, "GET", { params: { id: answer.body.burn.id } })).body.burn).toMatchObject({ handle: ana.handle });
  });

  it("estimates 6 dollars per million tokens when no cost is sent", async () => {
    const answer = await call(postBurn, "POST", { as: await person("ana"), body: form({ image: image(), tokens: "2000000" }) });
    expect(answer.body.burn.cost).toBe(12);
  });

  it("refuses visitors and bad input, and stores nothing", async () => {
    const ana = await person("ana");
    const send = async (fields: Record<string, string | File>) => (await call(postBurn, "POST", { as: ana, body: form(fields) })).status;
    expect((await call(postBurn, "POST", { body: form({ image: image(), tokens: "1" }) })).status).toBe(401);
    expect((await call(postBurn, "POST", { as: ana, body: { tokens: 1 } })).status).toBe(415);
    for (const tokens of ["", "0", "-5", "many"]) expect(await send({ image: image(), tokens })).toBe(400);
    expect(await send({ tokens: "1" })).toBe(400);
    expect(await send({ image: image("text/html"), tokens: "1" })).toBe(415);
    expect(await send({ image: image("image/png", 12 * 1024 * 1024 + 1), tokens: "1" })).toBe(413);
    expect(await send({ image: image(), tokens: "1", caption: "what the fuck" })).toBe(400);
    expect(await sql("select 1 from public.burns where user_id = $1", [ana.id])).toEqual([]);
    expect(await files(ana.id)).toEqual([]);
  });
});

describe("deleting an account", () => {
  it("removes everything of one person and nothing of others", async () => {
    const [ana, ben] = [await person("ana"), await person("ben")];
    await follow(ben, ana);
    const kept = await burn(ben);
    await burn(ana);
    await call(avatar, "POST", { as: ana, body: form({ image: image() }) });
    await call(avatar, "POST", { as: ben, body: form({ image: image() }) });
    await sql("insert into storage.objects (bucket_id, name, owner_id) select 'burns', $1 || '/' || n || '.png', $1 from generate_series(1, 230) n", [ana.id]);

    expect((await call(deleteAccount, "DELETE")).status).toBe(401);
    expect((await call(deleteAccount, "DELETE", { as: ana })).body).toEqual({ ok: true });
    expect(await files(ana.id)).toEqual([]);
    expect(await stored(ana.id)).toBeUndefined();
    expect(await sql("select 1 from auth.users where id = $1", [ana.id])).toEqual([]);
    expect(await sql("select 1 from public.follows where following_id = $1", [ana.id])).toEqual([]);
    expect(await sql("select id from public.burns where user_id = $1", [ben.id])).toEqual([{ id: kept }]);
    expect((await files(ben.id)).length).toBe(1);
    expect((await call(deleteAccount, "DELETE", { as: ana })).status).toBe(401);
  });
});

describe("signing in from the iPhone app", () => {
  it("gives a session for the right password only", async () => {
    const ana = await person("ana");
    const signIn = (password: string) => call(mobile, "POST", { body: { action: "sign-in", email: ` ${ana.handle.toUpperCase()}@example.com `, password } });
    expect((await signIn("password")).body).toEqual({ session: { accessToken: ana.token, refreshToken: `refresh-${ana.id}`, expiresAt: expect.any(Number) } });
    const wrong = await signIn("wrong-password");
    expect(wrong.status).toBe(400);
    expect(wrong.body.session).toBeUndefined();
  });

  it("renews a session, and refuses a wrong or missing refresh token", async () => {
    const ana = await person("ana");
    const refresh = (refreshToken?: string) => call(mobile, "POST", { body: { action: "refresh", refreshToken } });
    expect((await refresh(`refresh-${ana.id}`)).body.session.accessToken).toBe(ana.token);
    expect((await refresh("refresh-nobody")).status).toBe(400);
    expect((await refresh()).status).toBe(400);
  });

  it("signs up without a session until the email is confirmed", async () => {
    const answer = await call(mobile, "POST", { body: { action: "sign-up", email: "new@example.com", password: "password", handle: "Newcomer", displayName: "New" } });
    expect(answer.body).toEqual({ session: null, requiresEmailConfirmation: true });
    expect(await sql("select 1 from public.profiles where handle = 'newcomer'")).toEqual([]);
    await sql("update auth.users set email_confirmed_at = now() where email = 'new@example.com'");
    expect(await sql("select display_name from public.profiles where handle = 'newcomer'")).toEqual([{ display_name: "New" }]);
  });

  it("takes the name from Apple once, and never over a name somebody chose", async () => {
    const ana = await person("ana");
    const apple = (fullName: string) => call(mobile, "POST", { body: { action: "apple", idToken: `apple-${ana.id}`, nonce: "nonce", fullName } });
    await sql("update public.profiles set display_name = handle where id = $1", [ana.id]);
    expect((await apple("Ana Apple")).body.session.accessToken).toBe(ana.token);
    expect((await stored(ana.id)).display_name).toBe("Ana Apple");
    await apple("Somebody Else");
    expect((await stored(ana.id)).display_name).toBe("Ana Apple");
    expect((await call(mobile, "POST", { body: { action: "apple", idToken: "", nonce: "" } })).status).toBe(400);
  });

  it("refuses unknown actions and incomplete details", async () => {
    for (const body of ["not json", {}, { action: "sign-in", email: "a@example.com", password: "short" }, { action: "sign-up", email: "a@example.com", password: "password", handle: "ab" }, { action: "admin", email: "a@example.com", password: "password" }]) {
      expect((await call(mobile, "POST", { body })).status).toBe(400);
    }
  });
});
