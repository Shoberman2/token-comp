// tokscale crates/tokscale-core/src/sessions/cline.rs and Cline's VS Code message-translator.ts.
import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { counts, fixture, read, ts } from "./source-fixture.mjs";

test("Cline classic keeps independent cache buckets and CLI splits gross input", async (t) => {
  const f = fixture(t);
  const { appDataDir } = await import("../lib/util.mjs");
  const { default: source } = await import("../lib/sources/cline.mjs");
  const dirname = path.relative(f.root, appDataDir());
  const row = { type: "say", say: "api_req_started", ts, modelInfo: { modelId: "claude-sonnet-4" },
    text: JSON.stringify({ tokensIn: 20, tokensOut: 5, cacheReads: 50, cacheWrites: 10, cost: 0.01 }) };
  for (const editor of ["Windsurf", "Kiro"]) {
    f.json(path.join(dirname, editor, "User/globalStorage/saoudrizwan.claude-dev/tasks/a/ui_messages.json"), [row, row]);
  }
  const cli = { role: "assistant", id: "one", ts, modelInfo: { id: "gpt-5" },
    metrics: { inputTokens: 80, outputTokens: 5, cacheReadTokens: 50, cacheWriteTokens: 10 } };
  f.json(".cline/data/sessions/session/session.messages.json", { sessionId: "session", messages: [cli, cli] });
  assert.deepEqual(counts(await read(source)), [[20, 5, 50, 10, 0], [20, 5, 50, 10, 0]]);
});
