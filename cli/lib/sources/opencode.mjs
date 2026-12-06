// OpenCode maintains legacy message JSON, v1 message rows and v2 session_message rows.
import path from "node:path";
import fs from "node:fs";
import { dataHome, exists, readJsonFile, walkFiles } from "../util.mjs";
import { events } from "./shared.mjs";
import { openCodeRecorder, readOpenCodeDb } from "./opencode-storage.mjs";

function locations() {
  const root = path.join(dataHome(), "opencode");
  const configured = process.env.OPENCODE_DB;
  let dbs = [];
  try {
    dbs = fs.readdirSync(root).filter((name) => /^opencode(?:-.+)?\.db$/.test(name)).map((name) => path.join(root, name));
  } catch {}
  if (configured && configured !== ":memory:") {
    dbs.push(path.resolve(root, configured));
  }
  return { dbs: [...new Set(dbs)].filter(exists), legacy: path.join(root, "storage", "message") };
}

const source = {
  id: "opencode",
  tool: "OpenCode",
  where() {
    const { dbs, legacy } = locations();
    return [...dbs, ...[legacy].filter(exists)];
  },
  async read(onEvent) {
    const record = openCodeRecorder(events(source, onEvent));
    const { dbs, legacy } = locations();
    let files = 0;
    for (const db of dbs) if (await readOpenCodeDb(db, record)) files++;
    for (const file of walkFiles(legacy, (name) => name.endsWith(".json"))) {
      files++;
      const d = readJsonFile(file);
      if (d?.role !== "assistant") continue;
      record(d, d.id || path.basename(file, ".json"), d.sessionID || path.basename(path.dirname(file)));
    }
    return files;
  },
};
export default source;
