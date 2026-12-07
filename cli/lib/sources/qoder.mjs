// Qoder CLI's measured assistant usage, streaming snapshots, and regional project paths:
// https://github.com/junhoyeo/tokscale/blob/e8af7aa8e9101104ce231720feb0c62fc1764b38/crates/tokscale-core/src/sessions/qoder.rs
import path from "node:path";
import { exists, home, num, toMs, walkJsonl } from "../util.mjs";
import { events, scanJson } from "./shared.mjs";

const source = {
  id: "qoder",
  tool: "Qoder",
  where() {
    return [...new Set([
      process.env.QODER_CONFIG_DIR || path.join(home(), ".qoder"),
      process.env.QODERCN_CONFIG_DIR || path.join(home(), ".qoder-cn"),
    ].map((root) => path.join(root, "projects")))].filter(exists);
  },
  async read(onEvent) {
    const emit = events(source, onEvent);
    const calls = new Map();
    let files = 0;
    for (const dir of source.where()) {
      for (const file of walkJsonl(dir)) {
        files++;
        await scanJson(file, ['"usage"'], (row) => {
          const m = row.message;
          const u = m?.usage;
          const time = toMs(row.timestamp);
          if (row.type !== "assistant" || m?.role !== "assistant" || !u || !time) return;
          const session = row.sessionId || path.basename(file, ".jsonl");
          const key = m.id || u.request_id || row.uuid;
          if (!key) return;
          const input = num(u.input_tokens);
          const output = num(u.output_tokens);
          const cacheRead = num(u.cache_read_input_tokens);
          const cacheWrite = num(u.cache_creation_input_tokens);
          const total = input + output + cacheRead + cacheWrite;
          const prior = calls.get(key);
          if (!total || (prior && (total < prior.total || (total === prior.total && time >= prior.event.time)))) return;
          calls.set(key, {
            total,
            event: {
              time, model: m.model, session, cwd: row.cwd, sidechain: row.isSidechain,
              input, output, cacheRead, cacheWrite, reasoning: u.thinking_tokens,
              cacheWrite1h: u.cache_creation?.ephemeral_1h_input_tokens,
            },
          });
        });
      }
    }
    for (const { event } of calls.values()) emit(event);
    return files;
  },
};
export default source;
