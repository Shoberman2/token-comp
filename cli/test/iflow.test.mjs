import assert from "node:assert/strict";
import test from "node:test";
import source from "../lib/sources/iflow.mjs";
import { counts, fixture, read, time, ts } from "./source-fixture.mjs";

test("iFlow reads measured assistant message counts and ignores zeroed UI records", async (t) => {
  const f = fixture(t);
  const row = {
    type: "assistant", sessionId: "session-1", timestamp: time,
    message: { id: "msg-1", type: "message", role: "assistant", model: "qwen3-coder", usage: { input_tokens: 120, output_tokens: 15 } },
  };
  f.jsonl(".iflow/projects/-work-demo/session-1.jsonl",
    { type: "user", cwd: "/work/demo", message: { role: "user" } },
    row, row,
    { ...row, message: { ...row.message, id: "msg-2", usage: { input_tokens: 0, output_tokens: 0 } } },
  );
  const result = await read(source);
  assert.deepEqual(counts(result), [[120, 15, 0, 0, 0]]);
  assert.equal(result[0].project, "demo");
  assert.equal(result[0].ts, ts);
});
