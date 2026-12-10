import assert from "node:assert/strict";
import test from "node:test";
import source from "../lib/sources/junie.mjs";
import { counts, fixture, read, ts } from "./source-fixture.mjs";

test("Junie reads dated model usage rows and keeps separate entries in one event", async (t) => {
  const f = fixture(t);
  const u = { model: "gpt-4.1", inputTokens: 20, outputTokens: 15, cacheInputTokens: 4, cacheCreateTokens: 2, reasoningTokens: 3, cost: 0.04 };
  const row = {
    kind: "SessionA2uxEvent", timestampMs: ts,
    event: { agentEvent: { kind: "LlmResponseMetadataEvent", agent: { id: "main" }, modelUsage: [u, u] } },
  };
  f.jsonl(".junie/sessions/session-1/events.jsonl", row, row, { ...row, timestampMs: null }, { ...row, kind: "SessionUpdatedEvent" });
  const result = await read(source);
  assert.deepEqual(counts(result), [[20, 15, 4, 2, 3], [20, 15, 4, 2, 3]]);
  assert.equal(result[0].cost, 0.04);
  assert.equal(result[0].ts, ts);
});
