import { createHash, randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { DELETE, POST as sync } from "@/app/api/sync/route";
import { POST as exchange } from "@/app/api/sync/exchange/route";
import { GET as pairStatus, POST as pair } from "@/app/api/sync/pair/route";
import { POST as approve } from "@/app/api/sync/token/route";
import { hasPosted } from "@/lib/social";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { call, person, sql, startSupabase, type Person } from "./support/supabase";

startSupabase();

const today = () => new Date().toISOString().slice(0, 10);
const day = (tokens: number, extra = {}) => ({ day: today(), tools: [{ name: "Codex", tokens }], models: [{ name: "gpt-6", tokens, cost: 2.5 }], ...extra });
const newVerifier = () => randomBytes(32).toString("base64url");
const challengeFor = (verifier: string) => createHash("sha256").update(verifier).digest("base64url");
async function code(who: Person, verifier: string) {
  const answer = await call(approve, "POST", { as: who, body: { label: "Laptop", challenge: challengeFor(verifier) } });
  expect(answer.status).toBe(200);
  return answer.body.code as string;
}
async function connect(who: Person) {
  const verifier = newVerifier();
  return (await call(exchange, "POST", { body: { code: await code(who, verifier), verifier } })).body.token as string;
}

describe("connecting a computer", () => {
  it("needs a signed-in person, JSON, and a request from this site", async () => {
    const ana = await person("ana");
    const body = { label: "Laptop", challenge: challengeFor(newVerifier()) };
    expect((await call(approve, "POST", { body })).status).toBe(401);
    expect((await call(approve, "POST", { as: "token-nobody", body })).status).toBe(401);
    expect((await call(approve, "POST", { as: ana, body, headers: { "content-type": "text/plain" } })).status).toBe(415);
    expect((await call(approve, "POST", { as: ana, body, headers: { origin: "https://evil.example" } })).status).toBe(403);
    expect((await call(approve, "POST", { as: ana, body: { challenge: "short" } })).status).toBe(400);
    expect(await sql("select 1 from public.sync_codes")).toEqual([]);
  });

  it("gives the token only to whoever holds the verifier, once", async () => {
    const ana = await person("ana");
    const verifier = newVerifier();
    const mine = await code(ana, verifier);
    const thief = await call(exchange, "POST", { body: { code: mine, verifier: newVerifier() } });
    expect(thief.status).toBe(401);
    expect(await sql("select 1 from public.sync_tokens where user_id = $1", [ana.id])).toEqual([]);

    const first = await call(exchange, "POST", { body: { code: mine, verifier } });
    expect(first.body).toEqual({ token: expect.stringMatching(/^btm_[0-9a-f]{48}$/), handle: ana.handle });
    expect((await call(exchange, "POST", { body: { code: mine, verifier } })).status).toBe(401);
    expect(JSON.stringify(await sql("select * from public.sync_tokens"))).not.toContain(first.body.token);
  });

  it("refuses a code that is late or malformed", async () => {
    const ana = await person("ana");
    const verifier = newVerifier();
    const late = await code(ana, verifier);
    await sql("update public.sync_codes set expires_at = now() - interval '1 second'");
    expect((await call(exchange, "POST", { body: { code: late, verifier } })).status).toBe(401);
    for (const body of [{}, { code: "btc_1", verifier }, { code: late, verifier: "short" }, { code: late, verifier: "x".repeat(129) }, "not json"]) {
      expect((await call(exchange, "POST", { body })).status).toBe(400);
    }
  });
});

describe("connecting with one pasted command", () => {
  const newPair = async (who: Person) => (await call(pair, "POST", { as: who })).body as { id: string; code: string };
  const use = (code: string, name = "Ana's MacBook") => call(exchange, "POST", { body: { code, name } });
  const status = async (who: Person, id: string) => (await call(pairStatus, "GET", { as: who, path: `/?id=${id}` })).body;

  it("gives a code only to the signed-in person, on this site", async () => {
    const ana = await person("ana");
    expect((await call(pair, "POST")).status).toBe(401);
    expect((await call(pair, "POST", { as: "token-nobody" })).status).toBe(401);
    expect((await call(pair, "POST", { as: ana, headers: { origin: "https://evil.example" } })).status).toBe(403);
    const { id, code } = await newPair(ana);
    expect(code).toMatch(/^[0-9A-HJKMNP-TV-Z]{5}-[0-9A-HJKMNP-TV-Z]{5}$/);
    expect(JSON.stringify(await sql("select * from public.pair_codes where id = $1", [id]))).not.toContain(code.slice(0, 5));
  });

  it("connects the computer once and tells the page when usage arrives", async () => {
    const [ana, bob] = [await person("ana"), await person("bob")];
    const { id, code } = await newPair(ana);
    expect(await status(ana, id)).toEqual({ expired: false, computer: null, posted: false });

    const first = await use(code);
    expect(first.status).toBe(200);
    expect(first.body).toEqual({ token: expect.stringMatching(/^btm_[0-9a-f]{48}$/), handle: ana.handle });
    expect((await use(code)).status).toBe(401);
    expect(await status(ana, id)).toEqual({ expired: false, computer: "Ana's MacBook", posted: false });

    const supabase = await createServerSupabaseClient(new Request("http://site.test", { headers: { authorization: `Bearer ${ana.token}` } }));
    expect(await hasPosted(ana.id, supabase)).toBe(false);
    await call(sync, "POST", { as: first.body.token, body: { device: "device-one", days: [day(500)] } });
    expect(await status(ana, id)).toEqual({ expired: false, computer: "Ana's MacBook", posted: true });
    expect(await hasPosted(ana.id, supabase)).toBe(true);

    // Someone else's code says nothing.
    expect(await status(bob, id)).toEqual({ expired: true, computer: null, posted: false });
    expect((await call(pairStatus, "GET", { path: `/?id=${id}` })).status).toBe(401);
    expect((await call(pairStatus, "GET", { as: ana, path: "/?id=nope" })).status).toBe(400);
  });

  it("reads a code typed by hand", async () => {
    const ana = await person("ana");
    await sql("insert into public.pair_codes (user_id, code_hash) values ($1, encode(extensions.digest('01AB101XYZ', 'sha256'), 'hex'))", [ana.id]);
    expect((await use("oiabl-oixyz")).status).toBe(200);
  });

  it("refuses a late code, and one from the approval page without its verifier", async () => {
    const ana = await person("ana");
    const { id, code: late } = await newPair(ana);
    await sql("update public.pair_codes set expires_at = now() - interval '1 second' where id = $1", [id]);
    expect((await use(late)).status).toBe(401);
    expect(await status(ana, id)).toMatchObject({ expired: true });
    expect((await use(await code(ana, newVerifier()))).status).toBe(400);
    expect(await sql("select 1 from public.sync_tokens where user_id = $1", [ana.id])).toEqual([]);
  });

  it("still counts the post of a computer that logged out since", async () => {
    const ana = await person("ana");
    const { id, code } = await newPair(ana);
    const { body } = await use(code);
    await call(sync, "POST", { as: body.token, body: { device: "device-one", days: [day(500)] } });
    await call(DELETE, "DELETE", { as: body.token });
    expect(await status(ana, id)).toMatchObject({ posted: true });
  });

  it("still tells a page that comes back after the hour what happened", async () => {
    const ana = await person("ana");
    const [used, unused] = [await newPair(ana), await newPair(ana)];
    const { body } = await use(used.code);
    await call(sync, "POST", { as: body.token, body: { device: "device-one", days: [day(500)] } });
    await sql("update public.pair_codes set created_at = now() - interval '2 hours', expires_at = now() - interval '1 hour', used_at = used_at - interval '90 minutes' where user_id = $1", [ana.id]);
    await newPair(await person("bob")); // tidies up
    expect(await status(ana, used.id)).toEqual({ expired: false, computer: "Ana's MacBook", posted: true });
    expect(await status(ana, unused.id)).toMatchObject({ expired: true });
    expect((await use(used.code)).status).toBe(401);
  });

  it("keeps every command working when the page is open many times, up to a limit", async () => {
    const ana = await person("ana");
    const pairs = [];
    for (let i = 0; i < 30; i += 1) pairs.push(await newPair(ana));
    expect((await call(pair, "POST", { as: ana })).status).toBe(429);
    for (const { id } of [pairs[0], pairs[29]]) expect(await status(ana, id)).toMatchObject({ expired: false });
    expect((await use(pairs[0].code)).status).toBe(200);
    expect((await call(pair, "POST", { as: await person("bob") })).status).toBe(200);
  });

  it("does not take another computer's post for this one's", async () => {
    const ana = await person("ana");
    const old = await connect(ana);
    const { id, code } = await newPair(ana);
    await use(code, "New laptop");
    await call(sync, "POST", { as: old, body: { device: "device-old", days: [day(500)] } });
    expect(await status(ana, id)).toEqual({ expired: false, computer: "New laptop", posted: false });
  });

  it("never disconnects a computer in use to make room, only ones that stopped posting", async () => {
    const ana = await person("ana");
    const works = async (token: string) => (await call(sync, "POST", { as: token, body: { days: [] } })).status === 200;
    const tokens: string[] = [];
    for (let i = 0; i < 10; i += 1) tokens.push((await use((await newPair(ana)).code)).body.token);
    await use((await newPair(ana)).code);
    expect(await works(tokens[0])).toBe(true);
    await sql("update public.sync_tokens set created_at = now() - interval '40 days', last_used_at = null where user_id = $1 and token_hash = encode(extensions.digest($2, 'sha256'), 'hex')", [ana.id, tokens[1]]);
    await use((await newPair(ana)).code);
    expect(await works(tokens[1])).toBe(false);
    expect(await works(tokens[2])).toBe(true);
  });
});

describe("sending usage", () => {
  it("stores one post per day for the person the token belongs to", async () => {
    const ana = await person("ana");
    const token = await connect(ana);
    const answer = await call(sync, "POST", { as: token, body: { device: "device-one", days: [day(500)] } });
    expect(answer.status).toBe(200);
    expect(answer.body).toEqual({
      handle: ana.handle,
      profileUrl: `http://site.test/u/${ana.handle}`,
      burns: [{ day: today(), id: expect.any(String), tokens: 500 }],
    });
    await call(sync, "POST", { as: token, body: { device: "device-one", days: [day(400)] } });
    await call(sync, "POST", { as: token, body: { device: "device-two", days: [day(100)] } });
    expect(await sql("select tokens::int, cost, source from public.burns where user_id = $1", [ana.id]))
      .toEqual([{ tokens: 600, cost: 5, source: "sync" }]);
  });

  it("keeps names it does not know, and any other text, out of the post", async () => {
    const ana = await person("ana");
    const token = await connect(ana);
    const days = [day(500, { tools: [{ name: "/Users/ana/secret-project", tokens: 500 }], project: "secret-project", prompt: "secret-project" })];
    expect((await call(sync, "POST", { as: token, body: { device: "device-one", days } })).status).toBe(200);
    const [stored] = await sql("select * from public.burns where user_id = $1", [ana.id]);
    expect(JSON.stringify(stored)).not.toContain("secret-project");
    expect(stored.caption).toContain("Other");
  });

  it("refuses requests without a working token", async () => {
    const ana = await person("ana");
    const body = { device: "device-one", days: [day(500)] };
    expect((await call(sync, "POST", { body })).status).toBe(401);
    expect((await call(sync, "POST", { as: ana, body })).status).toBe(401);
    expect((await call(sync, "POST", { as: `btm_${"0".repeat(48)}`, body })).status).toBe(401);
    expect(await sql("select 1 from public.burns where user_id = $1", [ana.id])).toEqual([]);
  });

  it("refuses input that is broken, impossible or too large", async () => {
    const token = await connect(await person("ana"));
    const send = async (body: unknown, headers = {}) => (await call(sync, "POST", { as: token, body, headers })).status;
    expect(await send("not json")).toBe(400);
    expect(await send({ days: Array.from({ length: 32 }, () => day(1)) })).toBe(400);
    expect(await send({ days: [day(1, { day: "2020-01-01" })] })).toBe(400);
    expect(await send({ days: [day(1, { day: "2026-13-45" })] })).toBe(400);
    expect(await send({ days: [day(100_000_000_001)] })).toBe(400);
    expect(await send({ days: [], padding: "x".repeat(256 * 1024) })).toBe(413);
    expect(await send({ days: [] }, { "content-length": String(256 * 1024 + 1) })).toBe(413);
  });

  it("stops working after logout, for this computer only", async () => {
    const ana = await person("ana");
    const [laptop, desktop] = [await connect(ana), await connect(ana)];
    expect((await call(DELETE, "DELETE")).body).toEqual({ ok: true, revoked: false });
    expect((await call(DELETE, "DELETE", { as: laptop })).body).toEqual({ ok: true, revoked: true });
    expect((await call(DELETE, "DELETE", { as: laptop })).body).toEqual({ ok: true, revoked: false });
    expect((await call(sync, "POST", { as: laptop, body: { days: [] } })).status).toBe(401);
    expect((await call(sync, "POST", { as: desktop, body: { days: [] } })).status).toBe(200);
  });
});
