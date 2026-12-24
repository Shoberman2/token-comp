import { createHash, randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { DELETE, POST as sync } from "@/app/api/sync/route";
import { POST as exchange } from "@/app/api/sync/exchange/route";
import { POST as approve } from "@/app/api/sync/token/route";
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
