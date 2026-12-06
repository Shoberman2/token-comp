// tokscale crates/tokscale-core/src/sessions/roocode.rs and Roo commit 416fa5727e.
import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { counts, fixture, read, ts } from "./source-fixture.mjs";

test("Roo splits newer gross input and retains legacy Anthropic net input", async (t) => {
  const f = fixture(t);
  const { appDataDir } = await import("../lib/util.mjs");
  const { default: source } = await import("../lib/sources/roocode.mjs");
  const dir = path.relative(f.root, appDataDir());
  const row = { type: "say", say: "api_req_started", ts, modelInfo: { modelId: "claude-sonnet-4" },
    text: JSON.stringify({ apiProtocol: "anthropic", tokensIn: 100, tokensOut: 8, cacheReads: 60, cacheWrites: 10 }) };
  const old = { ...row, ts: Date.parse("2025-10-01T00:00:00Z") };
  f.json(path.join(dir, "VSCodium/User/globalStorage/rooveterinaryinc.roo-cline/tasks/a/ui_messages.json"), [row, row, old]);
  assert.deepEqual(counts(await read(source)), [[30, 8, 60, 10, 0], [100, 8, 60, 10, 0]]);
});
