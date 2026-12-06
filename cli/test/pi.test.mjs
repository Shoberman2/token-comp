// badlogic/pi-mono packages/coding-agent/src/core/session-manager.ts, including forkFrom.
import assert from "node:assert/strict";
import test from "node:test";
import { counts, fixture, read, time, ts } from "./source-fixture.mjs";

test("Pi counts a forked response once and retains recorded USD cost", async (t) => {
  const f = fixture(t);
  const { default: source } = await import("../lib/sources/pi.mjs");
  const row = { type: "message", id: "a", timestamp: time, message: {
    role: "assistant", model: "gpt-5", timestamp: ts, usage: {
      input: 30, output: 8, reasoning: 3, cacheRead: 40, cacheWrite: 5, cost: { total: 0.01 },
    },
  } };
  f.jsonl(".pi/agent/sessions/--work-demo--/a.jsonl", { type: "session", id: "original", cwd: "/work/demo" }, row);
  f.jsonl(".pi/agent/sessions/--work-demo--/fork.jsonl", { type: "session", id: "fork", cwd: "/work/demo" }, row);
  const rows = await read(source);
  assert.deepEqual(counts(rows), [[30, 8, 40, 5, 3]]);
  assert.equal(rows[0].cost, 0.01);
  assert.equal(rows[0].project, "demo");
});
