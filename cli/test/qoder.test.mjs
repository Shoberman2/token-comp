import assert from "node:assert/strict";
import test from "node:test";
import source from "../lib/sources/qoder.mjs";
import { counts, fixture, read, time, ts } from "./source-fixture.mjs";

test("Qoder reads the final counted assistant snapshot, including cache, but skips credit-only data", async (t) => {
  const f = fixture(t);
  const message = { id: "msg-1", role: "assistant", model: "qwen3.8-max" };
  const row = { type: "assistant", timestamp: time, sessionId: "s1", cwd: "/work/example" };
  f.jsonl(".qoder/projects/example/s1.jsonl",
    { ...row, message: { ...message, usage: { input_tokens: 4, output_tokens: 1 } } },
    {
      ...row, timestamp: new Date(ts + 1000).toISOString(),
      message: {
        ...message, stop_reason: "end_turn",
        usage: { input_tokens: 4, output_tokens: 8, cache_read_input_tokens: 20, cache_creation_input_tokens: 2, cache_creation: { ephemeral_1h_input_tokens: 1 }, thinking_tokens: 3 },
      },
    },
  );
  f.jsonl(".qoder-cn/projects/example/s2.jsonl",
    { ...row, sessionId: "s2", message: { ...message, id: "msg-2", usage: { input_tokens: 0, output_tokens: 0, credits: 9 } } },
  );
  const result = await read(source);
  assert.deepEqual(counts(result), [[4, 8, 20, 2, 3]]);
  assert.equal(result[0].cacheWrite1h, 1);
  assert.equal(result[0].ts, ts + 1000);
});
