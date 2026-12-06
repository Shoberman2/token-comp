// tokscale crates/tokscale-core/src/sessions/opencode_schema.rs and opencode_claude_agent.rs.
import assert from "node:assert/strict";
import test from "node:test";
import { counts, fixture, read, ts } from "./source-fixture.mjs";

test("OpenCode reconciles SQLite and legacy storage and excludes Claude Agent SDK mirrors", async (t) => {
  const f = fixture(t);
  const { default: source } = await import("../lib/sources/opencode.mjs");
  const row = { role: "assistant", id: "msg_a", sessionID: "ses_a", modelID: "gpt-5",
    time: { created: ts }, path: { root: "/work/demo" }, tokens: {
      input: 20, output: 7, reasoning: 2, cache: { read: 80, write: 10 },
    }, cost: 0.01 };
  f.json(".local/share/opencode/storage/message/ses_a/msg_a.json", row);
  const native = {
    ...row, providerID: "claude-agent", content: [{ native: { sessionID: "claude-native" } }],
  };
  f.jsonl(".claude/projects/demo/claude-native.jsonl", {
    type: "assistant", timestamp: new Date(ts).toISOString(), sessionId: "claude-native",
    message: { model: "claude-sonnet-4", usage: { input_tokens: 20, output_tokens: 7 } },
  });
  if (!await f.db(".local/share/opencode/opencode.db", `
    CREATE TABLE session_message (id TEXT, session_id TEXT, type TEXT, data TEXT);
    INSERT INTO session_message VALUES ('msg_a','ses_a','assistant','${JSON.stringify(row)}');
    INSERT INTO session_message VALUES ('msg_claude','ses_a','assistant','${JSON.stringify(native)}');
    INSERT INTO session_message VALUES ('msg_fork','ses_fork','assistant','${JSON.stringify({ ...row, id: "msg_fork" })}');
    INSERT INTO session_message VALUES ('bad','ses_a','assistant','{');
  `)) return;
  const rows = await read(source);
  assert.deepEqual(counts(rows), [[20, 9, 80, 10, 2]]);
  assert.equal(rows[0].project, "demo");
});
