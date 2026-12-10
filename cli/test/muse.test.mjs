import assert from "node:assert/strict";
import test from "node:test";
import source from "../lib/sources/muse.mjs";
import { counts, fixture, read, ts } from "./source-fixture.mjs";

test("Muse reads model completions in parent and child streams once, excluding parent aggregates", async (t) => {
  const f = fixture(t);
  const row = {
    stream: { kind: "session", id: "muse-1" }, sequence: 1, recorded_at: ts * 1000, payload_type: "runtime.session",
    payload: {
      kind: "run",
      event: {
        kind: "model_completed", model: "muse-spark", usage: { input_tokens: 100, output_tokens: 20, cached_tokens: 50, reasoning_tokens: 5 },
      },
    },
  };
  const dir = ".local/share/muse/sessions/2026/10/31/muse-1";
  f.jsonl(`${dir}/session.jsonl`, row, row,
    { ...row, sequence: 2, payload: { ...row.payload, event: { ...row.payload.event, kind: "workflow_child_lifecycle" } } },
  );
  f.jsonl(`${dir}/subagent/child/session.jsonl`, { ...row, stream: { id: "child" } });
  const result = await read(source);
  assert.deepEqual(counts(result), [[50, 20, 50, 0, 5], [50, 20, 50, 0, 5]]);
  assert.deepEqual(result.map((event) => event.sidechain), [false, true]);
  assert.equal(result[0].ts, ts);
});
