// Auggie's on-disk session format and completed-turn examples:
// https://github.com/junhoyeo/tokscale/blob/e8af7aa8e9101104ce231720feb0c62fc1764b38/crates/tokscale-core/src/sessions/augment.rs
import path from "node:path";
import { exists, home, num, readJsonFile, walkFiles } from "../util.mjs";
import { events, list } from "./shared.mjs";

const source = {
  id: "augment",
  tool: "Augment",
  where: () => [path.join(home(), ".augment", "sessions")].filter(exists),
  async read(onEvent) {
    const emit = events(source, onEvent);
    let files = 0;
    for (const dir of source.where()) {
      for (const file of walkFiles(dir, (name) => name.endsWith(".json"))) {
        files++;
        const data = readJsonFile(file);
        const session = data?.sessionId || path.basename(file, ".json");
        for (const [index, turn] of list(data?.chatHistory).entries()) {
          if (turn?.completed !== true) continue;
          const exchange = turn.exchange;
          const node = list(exchange?.response_nodes).slice().reverse().find((node) => {
            const u = node?.token_usage;
            return u && (num(u.input_tokens) + num(u.output_tokens) + num(u.cache_read_input_tokens) + num(u.cache_creation_input_tokens));
          });
          const u = node?.token_usage;
          if (!u) continue;
          emit({
            time: turn.finishedAt, model: exchange.model_id || data.agentState?.modelId, session,
            input: u.input_tokens, output: u.output_tokens,
            cacheRead: u.cache_read_input_tokens, cacheWrite: u.cache_creation_input_tokens,
            cacheWrite1h: u.cache_creation?.ephemeral_1h_input_tokens,
          }, JSON.stringify(exchange.request_id ? ["request", exchange.request_id] : [session, turn.sequenceId ?? index]));
        }
      }
    }
    return files;
  },
};
export default source;
