// google-gemini/gemini-cli packages/core/src/services/chatRecordingService.ts
import assert from "node:assert/strict";
import test from "node:test";
import { counts, fixture, read, time, ts } from "./source-fixture.mjs";

test("splits Gemini prompt cache and adds separately recorded thoughts", async (t) => {
  const f = fixture(t);
  const { default: source } = await import("../lib/sources/gemini.mjs");
  const header = { sessionId: "a", directories: ["/work/demo"] };
  const message = { type: "gemini", id: "one", timestamp: time, model: "gemini-2.5-pro",
    tokens: { input: 100, cached: 80, output: 5, thoughts: 7, tool: 2, total: 114 } };
  f.json(".gemini/tmp/demo/chats/session-a.json", { ...header, messages: [message, null] });
  f.jsonl(".gemini/tmp/demo/chats/session-a.jsonl", header, { ...message, tokens: null }, message, message);
  const rows = await read(source);
  assert.deepEqual(counts(rows), [[22, 12, 80, 0, 7]]);
  assert.equal(rows[0].ts, ts);
  assert.equal(rows[0].project, "demo");
});
