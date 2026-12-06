// tokscale crates/tokscale-core/src/sessions/kiro.rs, measured conversations_v2 request_metadata.
import assert from "node:assert/strict";
import test from "node:test";
import { counts, fixture, read, ts } from "./source-fixture.mjs";

test("Kiro uses measured request metadata and ignores context-size estimates", async (t) => {
  const f = fixture(t);
  const { default: source } = await import("../lib/sources/kiro.mjs");
  const conversation = { model_info: { model_id: "claude-sonnet-4" }, history: [
    { request_metadata: { request_start_timestamp_ms: ts, input_tokens: 10, token_usage: {
      input_tokens: 2, output_tokens: 9, cache_read_input_tokens: 80, cache_write_input_tokens: 5, reasoning_tokens: 4,
    } } },
    { request_metadata: { request_start_timestamp_ms: ts, response_size: 200, context_usage_percentage: 12 } },
  ] };
  if (!await f.db(".local/share/kiro-cli/data.sqlite3", `
    CREATE TABLE conversations_v2 (key TEXT, conversation_id TEXT, value TEXT);
    INSERT INTO conversations_v2 VALUES ('/work/demo','a','${JSON.stringify(conversation)}');
    INSERT INTO conversations_v2 VALUES ('/work/demo-copy','a','${JSON.stringify(conversation)}');
  `)) return;
  const rows = await read(source);
  assert.deepEqual(counts(rows), [[10, 9, 80, 5, 4]]);
  assert.equal(rows[0].project, "demo");
});
