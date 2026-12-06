// Pi session-manager stores one JSONL message entry per assistant response.
import path from "node:path";
import { exists, home, walkJsonl } from "../util.mjs";
import { camelUsage, events, scanJson } from "./shared.mjs";

const source = {
  id: "pi",
  tool: "Pi",
  where() {
    const agent = process.env.PI_CODING_AGENT_DIR || path.join(home(), ".pi", "agent");
    return [path.join(agent, "sessions")].filter(exists);
  },
  async read(onEvent) {
    const emit = events(source, onEvent);
    let files = 0;
    for (const dir of source.where()) {
      for (const file of walkJsonl(dir)) {
        let session = file;
        let cwd;
        files++;
        await scanJson(file, ['"session"', '"usage"'], (d) => {
          if (d.type === "session") {
            session = d.id || session;
            cwd = d.cwd;
          }
          const m = d.message;
          if (d.type !== "message" || m?.role !== "assistant" || !m.usage) return;
          const key = m.responseId
            ? JSON.stringify([m.provider, m.responseId])
            : d.id && JSON.stringify([d.id, m.timestamp || d.timestamp]);
          emit({ ...camelUsage(m.usage), time: m.timestamp || d.timestamp, model: m.model, session, cwd }, key);
        });
      }
    }
    return files;
  },
};
export default source;
