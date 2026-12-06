// tokscale crates/tokscale-core/src/sessions/qwen.rs and Qwen Code Storage.
import assert from "node:assert/strict";
import test from "node:test";
import { counts, fixture, read, time } from "./source-fixture.mjs";

test("Qwen handles both provider output conventions and copied records", async (t) => {
  const f = fixture(t);
  const { default: source } = await import("../lib/sources/qwen.mjs");
  const u = { promptTokenCount: 100, cachedContentTokenCount: 70, candidatesTokenCount: 20, thoughtsTokenCount: 6 };
  const row = { type: "assistant", sessionId: "a", uuid: "first", timestamp: time, model: "qwen3-coder",
    usageMetadata: { ...u, totalTokenCount: 120 } };
  f.jsonl(".qwen/projects/demo/chats/a.jsonl", row, row, { ...row, uuid: "second", usageMetadata: { ...u, totalTokenCount: 126 } });
  f.jsonl(".qwen/projects/demo/chats/copy.jsonl", row);
  assert.deepEqual(counts(await read(source)), [[30, 20, 70, 0, 6], [30, 26, 70, 0, 6]]);
});
