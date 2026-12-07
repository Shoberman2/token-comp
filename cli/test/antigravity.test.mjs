import assert from "node:assert/strict";
import test from "node:test";
import source from "../lib/sources/antigravity.mjs";
import { counts, fixture, read, ts } from "./source-fixture.mjs";

function varint(value) {
  const bytes = [];
  while (value >= 128) {
    bytes.push((value % 128) + 128);
    value = Math.floor(value / 128);
  }
  return Buffer.from([...bytes, value]);
}

function proto(fields) {
  return Buffer.concat(fields.flatMap(([field, value]) => {
    if (typeof value === "number") return [varint(field * 8), varint(value)];
    const data = Buffer.from(value);
    return [varint(field * 8 + 2), varint(data.length), data];
  }));
}

const hex = (buffer) => `X'${buffer.toString("hex")}'`;

test("Antigravity reads the generation and step timestamp layouts and deduplicates responses across stores", async (t) => {
  const f = fixture(t);
  const timestamp = proto([[1, ts / 1000], [2, 45000000]]);
  const generation = (response, date) => proto([[1, proto([
    [4, proto([[1, 1132], [2, 10], [3, 20], [4, 5], [5, 40], [9, 8], [10, 12], [11, response]])],
    [9, date ? proto([[4, date]]) : Buffer.from([16, 0])],
    [19, "gemini-3-flash-a"],
  ])]]);
  const old = generation("response-1", timestamp);
  const modern = generation("response-2");
  const undated = generation("response-3");
  const step = proto([[1, timestamp], [9, proto([[11, "response-2"]])], [20, proto([[3, 1]])]]);
  const schema = `CREATE TABLE gen_metadata (idx INTEGER, data BLOB);
    CREATE TABLE steps (step_type INTEGER, metadata BLOB);
    INSERT INTO steps VALUES (15, ${hex(step)});`;
  if (!await f.db(".gemini/antigravity/conversations/session.db", `${schema}
    INSERT INTO gen_metadata VALUES (0, ${hex(old)}), (1, ${hex(modern)}), (2, ${hex(undated)}), (3, X'0AFF');`)) return;
  if (!await f.db(".gemini/antigravity-cli/conversations/session.db", `${schema}
    INSERT INTO gen_metadata VALUES (0, ${hex(old)});`)) return;
  const result = await read(source);
  assert.deepEqual(counts(result), [[10, 20, 40, 5, 8], [10, 20, 40, 5, 8]]);
  assert.ok(result.every((event) => event.ts === ts + 45 && event.model === "gemini-3-flash-a"));
});
