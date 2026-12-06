// tokscale crates/tokscale-core/src/sessions/kilocode.rs, classic Roo-compatible tasks, and sessions/kilo.rs for the current backend.
import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { counts, fixture, read, ts } from "./source-fixture.mjs";

test("Kilo Code deduplicates copied tasks and subtracts cache from gross input", async (t) => {
  const f = fixture(t);
  const { appDataDir } = await import("../lib/util.mjs");
  const { default: source } = await import("../lib/sources/kilocode.mjs");
  const dir = path.relative(f.root, appDataDir());
  const row = { type: "say", say: "api_req_started", ts, modelInfo: { modelId: "gemini-2.5-pro" },
    text: JSON.stringify({ apiProtocol: "openai", tokensIn: 100, tokensOut: 8, cacheReads: 70, cacheWrites: 10 }) };
  for (const editor of ["Code - Insiders", "Trae"]) {
    f.json(path.join(dir, editor, "User/globalStorage/kilocode.kilo-code/tasks/kilo-a/ui_messages.json"), [row, null]);
  }
  const message = { role: "assistant", modelID: "gemini-2.5-pro", time: { created: ts },
    tokens: { input: 25, output: 5, cache: { read: 75, write: 10 } } };
  if (!await f.db(".local/share/kilo/kilo.db", `
    CREATE TABLE message (id TEXT, session_id TEXT, data TEXT);
    INSERT INTO message VALUES ('msg_a','new-a','${JSON.stringify(message)}');
  `)) return;
  assert.deepEqual(counts(await read(source)), [[20, 8, 70, 10, 0], [25, 5, 75, 10, 0]]);
});
