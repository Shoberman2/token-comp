// tokscale crates/tokscale-core/src/sessions/openclaw.rs, including Codex mirror identity.
import assert from "node:assert/strict";
import test from "node:test";
import * as zlib from "node:zlib";
import { counts, fixture, read, time, ts } from "./source-fixture.mjs";

test("OpenClaw deduplicates native transcripts and leaves locally logged Codex mirrors to Codex", async (t) => {
  const f = fixture(t);
  const { default: source } = await import("../lib/sources/openclaw.mjs");
  const id = "12345678-1234-1234-1234-123456789abc";
  const row = { type: "message", id: "abc", timestamp: time, message: {
    role: "assistant", model: "claude-sonnet-4", timestamp: ts,
    usage: { input: 30, output: 10, cacheRead: 40, cacheWrite: 5, cost: { total: 0.03 } },
  } };
  const header = { type: "session", id: "session", cwd: "/work/demo" };
  f.file(`.codex/sessions/2026/10/31/rollout-${id}.jsonl`, "");
  f.jsonl(".openclaw/agents/main/sessions/session.jsonl", header, row, {
    ...row, id: "mirror", message: { ...row.message, idempotencyKey: `codex-app-server:${id}:turn:assistant` },
  });
  f.jsonl(".openclaw/agents/main/sessions/session.jsonl.reset.2026", header, row);
  const rows = await read(source);
  assert.deepEqual(counts(rows), [[30, 10, 40, 5, 0]]);
  assert.equal(rows[0].cost, 0.03);
});

test("OpenClaw reads live SQLite assistant events and dedupes their JSONL copy", async (t) => {
  const f = fixture(t);
  const { default: source } = await import("../lib/sources/openclaw.mjs");
  const row = { type: "message", id: "event", message: {
    role: "assistant", model: "gpt-5", timestamp: ts,
    usage: { input: 15, output: 12, reasoningTokens: 7, cacheRead: 30 },
  } };
  const hasZstd = typeof zlib.zstdCompressSync === "function";
  const blob = hasZstd ? zlib.zstdCompressSync(Buffer.from(JSON.stringify({
    ...row, id: "new-event", message: { ...row.message, timestamp: ts + 12 },
  }))).toString("hex") : null;
  const compressed = blob ? `INSERT INTO transcript_events VALUES ('session', 2, NULL, ${ts + 12}, x'${blob}', 'assistant');` : "";
  if (!await f.db(".openclaw/agents/main/agent/openclaw-agent.sqlite", `
    CREATE TABLE transcript_events (session_id TEXT, seq INTEGER, event_json TEXT, created_at INTEGER,
      event_zstd BLOB, message_role TEXT);
    INSERT INTO transcript_events VALUES ('session', 1, '${JSON.stringify(row)}', ${ts}, NULL, 'assistant');
    ${compressed}
  `)) return;
  f.jsonl(".openclaw/agents/main/sessions/session.jsonl", row);
  assert.deepEqual(counts(await read(source)), Array.from({ length: hasZstd ? 2 : 1 }, () => [15, 12, 30, 0, 7]));
});
