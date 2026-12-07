// Antigravity's on-disk GeneratorMetadata and planner-step protobuf fields:
// https://github.com/junhoyeo/tokscale/blob/e8af7aa8e9101104ce231720feb0c62fc1764b38/crates/tokscale-core/src/sessions/antigravity_cli.rs
import path from "node:path";
import { exists, home, sqliteQuery, walkFiles } from "../util.mjs";
import { events } from "./shared.mjs";

function readVarint(buffer, cursor) {
  let value = 0n;
  for (let shift = 0n; shift <= 63n && cursor.offset < buffer.length; shift += 7n) {
    const byte = buffer[cursor.offset++];
    if (shift === 63n && byte > 1) throw new Error("Invalid protobuf varint");
    value |= BigInt(byte & 0x7f) << shift;
    if (byte < 0x80) return value <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(value) : null;
  }
  throw new Error("Invalid protobuf varint");
}

function fields(buffer) {
  if (!Buffer.isBuffer(buffer)) return new Map();
  const result = new Map();
  const cursor = { offset: 0 };
  try {
    while (cursor.offset < buffer.length) {
      const tag = readVarint(buffer, cursor);
      if (!tag || tag < 8 || tag > 0xffffffff) return new Map();
      const field = tag >>> 3;
      const type = tag & 7;
      if (type === 0) {
        result.set(field, readVarint(buffer, cursor));
      } else if (type === 2) {
        const length = readVarint(buffer, cursor);
        const end = cursor.offset + length;
        if (length === null || end > buffer.length) return new Map();
        result.set(field, buffer.subarray(cursor.offset, end));
        cursor.offset = end;
      } else if (type === 1 || type === 5) {
        cursor.offset += type === 1 ? 8 : 4;
        if (cursor.offset > buffer.length) return new Map();
      } else {
        return new Map();
      }
    }
  } catch {
    return new Map();
  }
  return result;
}

const nested = (message, field) => fields(message.get(field));
const integer = (message, field) => Number.isSafeInteger(message.get(field)) ? message.get(field) : undefined;
const string = (message, field) => Buffer.isBuffer(message.get(field)) ? message.get(field).toString("utf8") : undefined;
const fromHex = (hex) => fields(Buffer.from(hex, "hex"));

function timestamp(message) {
  const seconds = integer(message, 1);
  const nanos = integer(message, 2) ?? 0;
  if (seconds >= 1e9 && seconds < 1e10 && nanos < 1e9) return seconds * 1000 + Math.floor(nanos / 1e6);
}

async function stepTimes(file) {
  const byResponse = new Map();
  const byIndex = new Map();
  const steps = await sqliteQuery(file, "SELECT hex(metadata) AS blob FROM steps WHERE step_type = 15 AND metadata IS NOT NULL");
  for (const { blob } of steps || []) {
    const step = fromHex(blob);
    const time = timestamp(nested(step, 1));
    if (!time) continue;
    const response = string(nested(step, 9), 11);
    const index = integer(nested(step, 20), 3);
    if (response) byResponse.set(response, time);
    if (index !== undefined) byIndex.set(index, time);
  }
  return { byResponse, byIndex };
}

const source = {
  id: "antigravity",
  tool: "Antigravity",
  where() {
    return ["antigravity-cli", "antigravity"].map((name) =>
      path.join(home(), ".gemini", name, "conversations")).filter(exists);
  },
  async read(onEvent) {
    const emit = events(source, onEvent);
    let files = 0;
    for (const dir of source.where()) {
      for (const file of walkFiles(dir, (name) => name.endsWith(".db"))) {
        const rows = await sqliteQuery(file, "SELECT idx, hex(data) AS blob FROM gen_metadata ORDER BY idx");
        if (!rows?.length) continue;
        files++;
        const { byResponse, byIndex } = await stepTimes(file);
        const session = path.basename(file, ".db");
        for (const { idx, blob } of rows) {
          const model = nested(fromHex(blob), 1);
          const usage = nested(model, 4);
          const response = string(usage, 11);
          const time = timestamp(nested(nested(model, 9), 4)) ?? byResponse.get(response) ?? byIndex.get(idx);
          const reasoning = integer(usage, 9);
          const output = integer(usage, 3) ?? ((integer(usage, 10) ?? 0) + (reasoning ?? 0));
          emit({
            session, time, model: string(model, 19), input: integer(usage, 2), output,
            cacheWrite: integer(usage, 4), cacheRead: integer(usage, 5), reasoning,
          }, JSON.stringify(response ? ["response", response] : [session, idx]));
        }
      }
    }
    return files;
  },
};
export default source;
