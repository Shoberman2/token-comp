import assert from "node:assert/strict";
import test from "node:test";
import source from "../lib/sources/devin.mjs";
import { counts, fixture, read, time, ts } from "./source-fixture.mjs";

test("Devin CLI reads measured, dated response metrics and folds node updates", async (t) => {
  const f = fixture(t);
  const dir = ".local/share/devin/cli/sessions/session-dir";
  f.json(`${dir}/meta.json`, { id: "session-1", working_directory: "/work/demo" });
  const record = (id, metadata) => ({ kind: "node", at: time, node: { id, message: { role: "assistant", metadata } } });
  const metadata = { request_id: "req-1", generation_model: "claude-sonnet-4", created_at: time };
  const final = { ...metadata, metrics: { input_tokens: 50, output_tokens: 12, cache_read_tokens: 7, cache_creation_tokens: 2 } };
  f.jsonl(`${dir}/log.jsonl`,
    record(1, { ...metadata, metrics: { input_tokens: 50, output_tokens: 2 } }),
    record(1, final), record(2, final), record(3, { num_tokens: 25 }),
  );
  const result = await read(source);
  assert.deepEqual(counts(result), [[50, 12, 7, 2, 0]]);
  assert.equal(result[0].ts, ts);
  assert.equal(result[0].project, "demo");
});
