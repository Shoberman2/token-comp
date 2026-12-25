import { describe, expect, it } from "vitest";
import { POST as post } from "@/app/api/burns/route";
import { POST as sync } from "@/app/api/sync/route";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { burn, call, form, image, migrate, person, sql, startSupabase, type Person } from "./support/supabase";

startSupabase();

const LIMIT = 100_000_000_000;
const TOO_MANY = "That is more tokens than one person can use in a day.";
const send = (as: Person, tokens: number | string, extra = {}) =>
  call(post, "POST", { as, body: form({ image: image(), tokens: String(tokens), model: "Codex", ...extra }) });
const stored = async (who: Person) =>
  (await sql<{ tokens: number }>("select tokens from public.burns where user_id = $1 order by tokens", [who.id])).map((row) => Number(row.tokens));
const direct = async (who: Person) =>
  (await createServerSupabaseClient(new Request("http://site.test", { headers: { authorization: `Bearer ${who.token}` } })))!.from("burns");
const row = (who: Person, tokens: number, extra = {}) => ({ user_id: who.id, tokens, image_url: "https://example.com/a.png", ...extra });

/** A computer that syncs, without the sign-in that sync.test.ts covers. */
async function computer(who: Person, device: string) {
  const token = `btm_${[...device].map((c) => c.charCodeAt(0).toString(16)).join("").padEnd(48, "0")}`;
  await sql(
    `insert into public.sync_tokens (user_id, token_hash) values ($1, encode(extensions.digest($2, 'sha256'), 'hex'))
     on conflict (token_hash) do update set user_id = excluded.user_id`,
    [who.id, token],
  );
  return (tokens: number) =>
    call(sync, "POST", { as: token, body: { device, days: [{ day: new Date().toISOString().slice(0, 10), tools: [{ name: "Codex", tokens }] }] } });
}

describe("a screenshot", () => {
  it("over the limit is refused with a clear answer, before its picture is stored", async () => {
    const ana = await person("ana");
    for (const tokens of [LIMIT + 1, "9000000000000000000", "1e30"]) {
      expect(await send(ana, tokens)).toMatchObject({ status: 400, body: { error: TOO_MANY } });
    }
    expect([await stored(ana), await sql("select 1 from storage.objects")]).toEqual([[], []]);
  });

  it("counts with the person's other posts that day", async () => {
    const [ana, ben] = [await person("ana"), await person("ben")];
    await burn(ana, LIMIT, 1); // yesterday is its own day
    expect((await send(ana, 0.6 * LIMIT)).status).toBe(201);
    expect(await send(ana, 0.6 * LIMIT)).toMatchObject({ status: 400, body: { error: TOO_MANY } });
    expect((await send(ben, 0.6 * LIMIT)).status).toBe(201); // and so is somebody else's
    expect((await send(ana, 0.4 * LIMIT)).status).toBe(201); // exactly the limit
    expect((await send(ana, 1)).status).toBe(400);
    expect(await stored(ana)).toEqual([0.4 * LIMIT, 0.6 * LIMIT, LIMIT]);
    expect(await sql("select 1 from storage.objects")).toHaveLength(3); // the refused ones left no picture behind
  });

  it("needs a cost that is a number, up to $1,000,000", async () => {
    const ana = await person("ana");
    for (const cost of ["Infinity", "-Infinity", "NaN", "a lot", "1000000.01"]) {
      expect(await send(ana, 5, { cost }), cost).toMatchObject({ status: 400, body: { error: "Enter a cost of at most $1,000,000." } });
    }
    expect((await send(ana, 5, { cost: "1000000" })).body.burn.cost).toBe(1_000_000);
    expect((await send(ana, 2_000_000, { cost: "" })).body.burn.cost).toBe(12); // estimated, as before
  });
});

describe("asking the database directly", () => {
  it("the same limits hold", async () => {
    const ana = await person("ana");
    const db = await direct(ana);
    expect((await db.insert(row(ana, LIMIT + 1))).error).toMatchObject({ code: "22023", message: TOO_MANY });
    expect((await db.insert([row(ana, 0.6 * LIMIT), row(ana, 0.6 * LIMIT)])).error?.code).toBe("22023");
    for (const cost of ["Infinity", "NaN", 1_000_001]) {
      expect((await db.insert(row(ana, 5, { cost }))).error?.code, String(cost)).toBe("22023");
    }
    expect(await stored(ana)).toEqual([]);
    expect((await db.insert(row(ana, LIMIT))).error).toBeNull();
    expect((await db.insert(row(ana, 1))).error?.code).toBe("22023");
  });

  it("nobody picks the date of a post or rewrites one", async () => {
    const ana = await person("ana");
    const db = await direct(ana);
    expect((await db.insert(row(ana, 5, { created_at: "2099-01-01T00:00:00Z" }))).error?.code).toBe("42501");
    await burn(ana, 7);
    await (await computer(ana, "device-rewrite"))(500);
    for (const change of [{ tokens: LIMIT + 1 }, { tokens: 6 }, { created_at: "2099-01-01T00:00:00Z" }, { cost: 3 }]) {
      expect((await db.update(change).eq("user_id", ana.id)).error?.code).toBe("42501");
    }
    expect(await stored(ana)).toEqual([7, 500]);
  });
});

describe("sync", () => {
  it("and screenshots share one limit, whichever comes first", async () => {
    const ana = await person("ana");
    const laptop = await computer(ana, "device-laptop");
    await laptop(500);
    expect((await send(ana, LIMIT)).status).toBe(400); // the synced 500 count
    expect((await send(ana, LIMIT - 1000)).status).toBe(201);
    expect((await laptop(900)).status).toBe(200);
    expect(await stored(ana)).toEqual([900, LIMIT - 1000]);
    expect((await laptop(5000)).status).toBe(200); // never refused, but the day is full
    expect(await stored(ana)).toEqual([1000, LIMIT - 1000]);
  });

  it("still posts on a day that a screenshot filled up", async () => {
    const ana = await person("ana");
    await send(ana, LIMIT);
    expect((await (await computer(ana, "device-late"))(700)).status).toBe(200);
    expect(await stored(ana)).toEqual([1, LIMIT]); // a post needs at least one
  });

  it("holds a person's computers to the limit together, and refuses none of them", async () => {
    const ana = await person("ana");
    expect((await (await computer(ana, "device-one"))(0.6 * LIMIT)).status).toBe(200);
    expect((await (await computer(ana, "device-two"))(0.6 * LIMIT)).status).toBe(200);
    expect(await stored(ana)).toEqual([LIMIT]);
  });

  it("the migration leaves posts that are already over the limit alone, and they still sync", async () => {
    const ana = await person("ana");
    const laptop = await computer(ana, "device-old");
    await laptop(LIMIT);
    const before = 3 * LIMIT;
    await sql("alter table public.burns disable trigger check_burn_size");
    await burn(ana, before);
    await sql("update public.burns set tokens = $2 where user_id = $1", [ana.id, before]);
    await sql("update public.sync_contributions set tokens = $2 where user_id = $1", [ana.id, before]);
    await migrate("20261224233000_count_every_post.sql");
    await sql("alter table public.burns enable trigger check_burn_size");
    expect(await stored(ana)).toEqual([before, before]);
    expect((await laptop(LIMIT)).status).toBe(200);
    expect(await stored(ana)).toEqual([before, before]);
    expect((await (await computer(ana, "device-new"))(1)).status).toBe(200);
    expect(await stored(ana)).toEqual([before, before]);
  });
});
