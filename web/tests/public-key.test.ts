import { beforeAll, describe, expect, it } from "vitest";
import { createPublicSupabaseClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { POST as join } from "@/app/api/orgs/join/route";
import { POST as createOrg } from "@/app/api/orgs/route";
import { burn, call, person, sql, startSupabase, type Person } from "./support/supabase";

startSupabase();

// The public key ships with the site, so anybody can skip the API and ask the database directly.
let ana: Person;
let ben: Person;
const client = async (who?: Person) =>
  (who ? await createServerSupabaseClient(new Request("http://site.test", { headers: { authorization: `Bearer ${who.token}` } })) : createPublicSupabaseClient())!;

beforeAll(async () => {
  [ana, ben] = [await person("ana"), await person("ben")];
  const post = await burn(ben);
  const { body } = await call(createOrg, "POST", { as: ana, body: { name: "Private Club", visibility: "private" } });
  await call(join, "POST", { as: ana, body: { code: body.org.join_code } });
  await sql("insert into public.reports (reporter_id, burn_id, reason) values ($1, $2, 'Spam')", [ana.id, post]);
  await sql("insert into public.blocks (blocker_id, blocked_id) values ($1, $2)", [ana.id, ben.id]);
  const cara = await person("cara");
  await sql("insert into public.nudges (from_id, to_id) values ($1, $2)", [ana.id, cara.id]);
  await sql("insert into public.sync_tokens (user_id, token_hash) values ($1, 'hash')", [ana.id]);
});

describe("asking the database directly", () => {
  it("nobody reads invite codes, sync tokens or each computer's totals", async () => {
    for (const who of [undefined, ana, ben]) {
      const db = await client(who);
      expect((await db.from("profiles").select("handle, join_code")).error?.code).toBe("42501");
      for (const table of ["sync_tokens", "sync_codes", "sync_contributions"]) {
        expect((await db.from(table as never).select("*")).error?.code, table).toBe("42501");
      }
    }
  });

  it("others do not see a private group, a report, a block or a nudge", async () => {
    const db = await client(ben);
    for (const table of ["organizations", "organization_members", "reports", "blocks", "nudges"] as const) {
      expect((await db.from(table).select("*")).data, table).toEqual([]);
    }
  });

  it("nobody posts, follows or changes a profile as somebody else", async () => {
    const db = await client(ben);
    const post = { tokens: 5, image_url: "https://example.com/a.png" };
    expect((await db.from("burns").insert({ ...post, user_id: ana.id })).error?.code).toBe("42501");
    expect((await db.from("follows").insert({ follower_id: ana.id, following_id: ben.id })).error?.code).toBe("42501");
    await db.from("profiles").update({ display_name: "Changed" }).eq("id", ana.id);
    expect(await sql("select display_name from public.profiles where id = $1", [ana.id])).toEqual([{ display_name: "ana" }]);
  });

  it("a post cannot pretend that it was synced", async () => {
    const db = await client(ben);
    const post = { user_id: ben.id, tokens: 5, image_url: "https://example.com/a.png" };
    expect((await db.from("burns").insert({ ...post, source: "sync", usage_day: "2026-12-24" } as never)).error?.code).toBe("42501");
    expect((await db.from("burns").insert(post)).error).toBeNull();
  });
});
