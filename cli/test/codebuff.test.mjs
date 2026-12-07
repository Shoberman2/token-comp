import assert from "node:assert/strict";
import test from "node:test";
import source from "../lib/sources/codebuff.mjs";
import { counts, fixture, read, time, ts } from "./source-fixture.mjs";

test("Codebuff reads dated transcript entries that contain direct turn usage", async (t) => {
  const f = fixture(t);
  const row = {
    id: "a1", variant: "ai", timestamp: time,
    metadata: { model: "claude-sonnet-4", usage: { inputTokens: 20, outputTokens: 8, cacheReadInputTokens: 4, cacheCreationInputTokens: 1 } },
  };
  f.json(".config/manicode/projects/repo/chats/2026-10-31T14-00-00.000Z/chat-messages.json", [
    row, row, { ...row, id: "a2", timestamp: "02:00 PM" }, { ...row, id: "a3", metadata: {} },
    {
      id: "a4", variant: "ai", timestamp: time,
      metadata: { codebuff: { usage: { prompt_tokens: 30, completion_tokens: 5, prompt_tokens_details: { cached_tokens: 12 } } } },
    },
  ]);
  const result = await read(source);
  assert.deepEqual(counts(result), [[20, 8, 4, 1, 0], [18, 5, 12, 0, 0]]);
  assert.equal(result[0].ts, ts);
});
