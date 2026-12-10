import assert from "node:assert/strict";
import test from "node:test";
import source from "../lib/sources/augment.mjs";
import { counts, fixture, read, time, ts } from "./source-fixture.mjs";

test("Augment reads the last measured snapshot for each dated completed turn", async (t) => {
  const f = fixture(t);
  const turn = {
    completed: true, finishedAt: time, sequenceId: 1,
    exchange: {
      request_id: "request-1", model_id: "claude-sonnet-4",
      response_nodes: [
        { token_usage: { input_tokens: 4, output_tokens: 1 } },
        null,
        { token_usage: { input_tokens: 10, output_tokens: 8, cache_read_input_tokens: 25, cache_creation_input_tokens: 5 } },
        { token_usage: { input_tokens: 0, output_tokens: 0 } },
      ],
    },
  };
  const data = { sessionId: "s1", chatHistory: [turn, { ...turn, completed: false }, { ...turn, finishedAt: null }] };
  f.json(".augment/sessions/s1.json", data);
  f.json(".augment/sessions/copy.json", data);
  const result = await read(source);
  assert.deepEqual(counts(result), [[10, 8, 25, 5, 0]]);
  assert.equal(result[0].model, "claude-sonnet-4");
  assert.equal(result[0].ts, ts);
});
