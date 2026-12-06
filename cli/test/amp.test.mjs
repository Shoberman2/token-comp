// tokscale crates/tokscale-core/src/sessions/amp.rs, local thread and exported message usage.
import assert from "node:assert/strict";
import test from "node:test";
import { counts, fixture, read, time } from "./source-fixture.mjs";

test("Amp prefers ledger usage, with timestamped assistant usage as fallback", async (t) => {
  const f = fixture(t);
  const { default: source } = await import("../lib/sources/amp.mjs");
  const ledger = { timestamp: time, model: "claude-sonnet-4", toMessageId: 2,
    tokens: { input: 30, output: 5, cacheReadInputTokens: 70, cacheCreationInputTokens: 10 } };
  const usage = { timestamp: time, model: ledger.model, inputTokens: 30, outputTokens: 5,
    cacheReadInputTokens: 70, cacheCreationInputTokens: 10 };
  f.json(".local/share/amp/threads/T-a.json", { id: "T-a",
    usageLedger: { events: [ledger, ledger] },
    messages: [{ role: "assistant", messageId: 2, usage }, { role: "assistant", messageId: 4, usage }] });
  assert.deepEqual(counts(await read(source)), [[30, 5, 70, 10, 0], [30, 5, 70, 10, 0]]);
});
