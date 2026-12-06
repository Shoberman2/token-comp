// tokscale crates/tokscale-core/src/sessions/kimi.rs, legacy wire and Kimi Code wire.
import assert from "node:assert/strict";
import test from "node:test";
import { counts, fixture, read, ts } from "./source-fixture.mjs";

test("Kimi retains the final legacy usage snapshot and ignores new session-scope totals", async (t) => {
  const f = fixture(t);
  const { default: source } = await import("../lib/sources/kimi.mjs");
  const legacy = (output) => ({ timestamp: ts / 1000, message: { type: "StatusUpdate",
    payload: { message_id: "a", token_usage: { input_other: 20, output, input_cache_read: 50, input_cache_creation: 5 } } } });
  f.jsonl(".kimi/sessions/workspace/session/wire.jsonl", legacy(2), legacy(9), legacy(9));
  const modern = { type: "usage.record", usageScope: "turn", turnStep: "a.1", time: ts,
    usage: { inputOther: 12, output: 6, inputCacheRead: 21, inputCacheCreation: 3 } };
  f.jsonl(".kimi-code/sessions/workspace/session/agents/main/wire.jsonl",
    { type: "llm.request", model: "kimi-k2", turnStep: "a.1", time: ts }, modern, modern,
    { ...modern, usageScope: "session", turnStep: "a.2" });
  assert.deepEqual(counts(await read(source)), [[20, 9, 50, 5, 0], [12, 6, 21, 3, 0]]);
});
