// Meta Muse Code emits measured usage on model_completed records in session.jsonl:
// https://github.com/junhoyeo/tokscale/blob/e8af7aa8e9101104ce231720feb0c62fc1764b38/crates/tokscale-core/src/sessions/muse.rs
import path from "node:path";
import { dataHome, exists, num, walkFiles } from "../util.mjs";
import { events, scanJson } from "./shared.mjs";

const source = {
  id: "muse",
  tool: "Muse Code",
  where: () => [path.join(dataHome(), "muse", "sessions")].filter(exists),
  async read(onEvent) {
    const emit = events(source, onEvent);
    let files = 0;
    for (const dir of source.where()) {
      for (const file of walkFiles(dir, (name) => name === "session.jsonl")) {
        files++;
        const folder = path.dirname(file);
        const sidechain = path.basename(path.dirname(folder)) === "subagent";
        let cwd;
        await scanJson(file, ['"model_completed"', '"runtime.session.metadata"'], (row) => {
          if (row.payload_type === "runtime.session.metadata") {
            cwd = row.payload?.record?.workspace_root || cwd;
            return;
          }
          const event = row.payload?.event;
          if (row.payload_type !== "runtime.session" || event?.kind !== "model_completed" || !event.usage) return;
          const u = event.usage;
          const session = row.stream?.id || path.basename(folder);
          const input = num(u.input_tokens);
          const cacheRead = Math.min(input, num(u.cache_read_tokens ?? u.cached_tokens));
          emit({
            session, cwd, sidechain, time: row.recorded_at, model: event.model,
            input: input - cacheRead, output: u.output_tokens, cacheRead,
            cacheWrite: u.cache_write_tokens, reasoning: u.reasoning_tokens,
          }, row.sequence == null ? undefined : JSON.stringify([session, row.sequence]));
        });
      }
    }
    return files;
  },
};
export default source;
