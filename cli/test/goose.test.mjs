// block/goose crates/goose/src/session/session_manager.rs, usage_ledger migration and writer.
import assert from "node:assert/strict";
import test from "node:test";
import { counts, fixture, read, ts } from "./source-fixture.mjs";

test("Goose reads dated ledger rows and ignores carried-forward totals", async (t) => {
  const f = fixture(t);
  const { default: source } = await import("../lib/sources/goose.mjs");
  if (!await f.db(".local/share/goose/sessions/sessions.db", `
    CREATE TABLE sessions (id TEXT, model_config_json TEXT);
    CREATE TABLE usage_ledger (id INTEGER, session_id TEXT, created_timestamp INTEGER, model TEXT,
      input_tokens INTEGER, output_tokens INTEGER, cache_read_tokens INTEGER, cache_write_tokens INTEGER, cost REAL, cost_source TEXT);
    INSERT INTO sessions VALUES ('a','{"model_name":"claude-sonnet-4"}');
    INSERT INTO usage_ledger VALUES (1,'a',${ts / 1000},NULL,110,5,70,10,0.01,'provider_reported');
    INSERT INTO usage_ledger VALUES (2,'a',${ts / 1000},NULL,110,5,70,10,0.02,'carried_forward');
  `)) return;
  const rows = await read(source);
  assert.deepEqual(counts(rows), [[30, 5, 70, 10, 0]]);
  assert.equal(rows[0].ts, ts);
  assert.equal(rows[0].cost, 0.01);
});
