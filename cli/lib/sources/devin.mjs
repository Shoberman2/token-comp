// Devin CLI's append-only session log and per-response metrics:
// https://github.com/junhoyeo/tokscale/blob/e8af7aa8e9101104ce231720feb0c62fc1764b38/crates/tokscale-core/src/sessions/devin.rs
import path from "node:path";
import { appDataDir, dataHome, exists, readJsonFile, toMs, walkFiles } from "../util.mjs";
import { events, scanJson } from "./shared.mjs";

const source = {
  id: "devin",
  tool: "Devin CLI",
  where() {
    const roots = process.platform === "win32" ? [appDataDir(), dataHome()] : [dataHome()];
    return [...new Set(roots)].map((root) => path.join(root, "devin", "cli", "sessions")).filter(exists);
  },
  async read(onEvent) {
    const emit = events(source, onEvent);
    let files = 0;
    for (const dir of source.where()) {
      for (const file of walkFiles(dir, (name) => name === "log.jsonl")) {
        files++;
        const folder = path.dirname(file);
        const meta = readJsonFile(path.join(folder, "meta.json"));
        const session = meta?.id || path.basename(folder);
        const latest = new Map();
        await scanJson(file, ['"node"'], (row) => {
          if (row.kind !== "node" || !Number.isSafeInteger(row.node?.id)) return;
          const message = row.node.message;
          if (message?.role !== "assistant" || !message.metadata?.metrics) return;
          const m = message.metadata;
          const previous = latest.get(row.node.id);
          const time = toMs(m.created_at) ?? previous?.createdAt;
          latest.set(row.node.id, { metadata: m, createdAt: time, at: toMs(row.at) ?? previous?.at });
        });
        for (const [id, { metadata: m, createdAt, at }] of latest) {
          const u = m.metrics;
          emit({
            session, cwd: meta?.working_directory, time: createdAt ?? at,
            model: m.generation_model, input: u.input_tokens, output: u.output_tokens,
            cacheRead: u.cache_read_tokens, cacheWrite: u.cache_creation_tokens,
          }, JSON.stringify([session, m.request_id ? ["request", m.request_id] : ["node", id]]));
        }
      }
    }
    return files;
  },
};
export default source;
