// Kiro CLI conversations_v2 can contain measured counters in request_metadata.
import path from "node:path";
import { appDataDir, dataHome, exists, sqliteQuery } from "../util.mjs";
import { events, list, parseJson } from "./shared.mjs";

const source = {
  id: "kiro",
  tool: "Kiro",
  where() {
    return [...new Set([dataHome(), appDataDir()].map((root) => path.join(root, "kiro-cli", "data.sqlite3")))].filter(exists);
  },
  async read(onEvent) {
    const emit = events(source, onEvent);
    let files = 0;
    for (const file of source.where()) {
      const rows = await sqliteQuery(file, "SELECT key, conversation_id, value FROM conversations_v2");
      if (!rows) continue;
      files++;
      for (const row of rows) {
        const d = parseJson(row.value);
        for (const [index, turn] of list(d?.history).entries()) {
          const m = turn?.request_metadata;
          if (!m) continue;
          const nested = m.token_usage ?? m.usage;
          const usage = (keys) => keys.map((key) => m[key]).find((v) => v != null) ??
            keys.map((key) => nested?.[key]).find((v) => v != null);
          emit({
            time: m.request_start_timestamp_ms || m.stream_end_timestamp_ms,
            model: m.model_id || d.model_info?.model_id, cwd: row.key, session: row.conversation_id,
            input: usage(["input_tokens", "uncached_input_tokens", "input_token_count"]),
            output: usage(["output_tokens", "output_token_count"]),
            cacheRead: usage(["cache_read_input_tokens", "cache_read_tokens", "cache_read"]),
            cacheWrite: usage(["cache_write_input_tokens", "cache_write_tokens", "cache_creation_input_tokens", "cache_write"]),
            reasoning: usage(["reasoning_tokens", "thinking_tokens", "reasoning_token_count"]),
          }, JSON.stringify([row.conversation_id, index]));
        }
      }
    }
    return files;
  },
};
export default source;
