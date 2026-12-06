// tokscale crates/tokscale-core/src/sessions/copilot_session_{store,state}.rs and copilot_vscode.rs.
import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { counts, fixture, read, time, ts } from "./source-fixture.mjs";

test("Copilot joins local usage stores without counting mirrored events again", async (t) => {
  const f = fixture(t);
  const { appDataDir } = await import("../lib/util.mjs");
  const { default: source } = await import("../lib/sources/copilot.mjs");
  const row = { type: "session.usage_record", id: "a", timestamp: time, data: { usage: {
    inputTokens: 100, outputTokens: 20, cacheReadTokens: 70, cacheWriteTokens: 5, reasoningTokens: 8, model: "gpt-5",
  } } };
  f.jsonl(".copilot/session-state/session/events.jsonl", row, row, {
    ...row, id: "b", timestamp: "2026-10-31T14:00:05Z",
  });
  if (!await f.db(".copilot/session-store.db", `
    CREATE TABLE sessions (id TEXT, cwd TEXT);
    CREATE TABLE assistant_usage_events (id INTEGER, session_id TEXT, model TEXT, copilot_usage_model TEXT,
      input_tokens INTEGER, output_tokens INTEGER, cache_read_tokens INTEGER, cache_write_tokens INTEGER,
      reasoning_tokens INTEGER, created_at TEXT);
    INSERT INTO assistant_usage_events VALUES (1,'session','gpt-5',NULL,100,20,70,5,8,'${time}');
  `)) return;
  const dir = path.relative(f.root, appDataDir());
  f.jsonl(path.join(dir, "Code/User/workspaceStorage/demo/chatSessions/editor.jsonl"),
    { kind: 0, v: { requests: [{ requestId: "editor", timestamp: ts, modelId: "copilot/gpt-5" }] } },
    { kind: 1, k: ["requests", 0, "result", "metadata"], v: { promptTokens: 30, outputTokens: 10 } });
  assert.deepEqual(counts(await read(source)), [[25, 20, 70, 5, 8], [25, 20, 70, 5, 8], [30, 10, 0, 0, 0]]);
});
