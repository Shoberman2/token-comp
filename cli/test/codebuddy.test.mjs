import assert from "node:assert/strict";
import test from "node:test";
import source from "../lib/sources/codebuddy.mjs";
import { counts, fixture, read, ts } from "./source-fixture.mjs";

test("CodeBuddy reads completed transcript usage and proves cache overlap from the total", async (t) => {
  const f = fixture(t);
  const row = {
    type: "message", role: "assistant", status: "completed", sessionId: "s1", timestamp: ts,
    providerData: { model: "glm-5.2", messageId: "msg-1" },
    message: { usage: { input_tokens: 20, output_tokens: 8, total_tokens: 28, cache_read_input_tokens: 15 } },
  };
  f.jsonl(".codebuddy/projects/example/s1.jsonl",
    row, row,
    { ...row, status: "streaming", providerData: { messageId: "msg-2" } },
    { ...row, providerData: { messageId: "msg-3" }, message: { usage: { input_tokens: 20, output_tokens: 8, cache_read_input_tokens: 15 } } },
    {
      type: "function_call", timestamp: ts + 1, sessionId: "s1",
      providerData: { requestModelId: "minimax-m3", messageId: "msg-4", rawUsage: { prompt_tokens: 3, completion_tokens: 2 } },
    },
  );
  const result = await read(source);
  assert.deepEqual(counts(result), [[5, 8, 15, 0, 0], [3, 2, 0, 0, 0]]);
  assert.equal(result[0].model, "glm-5.2");
  assert.equal(result[1].model, "minimax-m3");
});
