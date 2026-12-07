// The Apache-licensed iFlow CLI v0.5.19 bundle saves assistant usage via
// recordAssistantResponse -> createAssistantMessage -> saveMessage in bundle/iflow.js.
// https://www.npmjs.com/package/@iflow-ai/iflow-cli/v/0.5.19
import path from "node:path";
import { exists, home, walkJsonl } from "../util.mjs";
import { events, scanJson } from "./shared.mjs";

const source = {
  id: "iflow",
  tool: "iFlow CLI",
  where: () => [path.join(process.env.IFLOW_HOME || path.join(home(), ".iflow"), "projects")].filter(exists),
  async read(onEvent) {
    const emit = events(source, onEvent);
    let files = 0;
    for (const dir of source.where()) {
      for (const file of walkJsonl(dir)) {
        files++;
        let cwd;
        await scanJson(file, ['"usage"', '"cwd"'], (row) => {
          if (row.type === "user" && row.cwd) cwd = row.cwd;
          const m = row.message;
          if (row.type !== "assistant" || m?.role !== "assistant" || !m.usage) return;
          const session = row.sessionId || path.basename(file, ".jsonl");
          emit({
            session, cwd, time: row.timestamp, model: m.model, sidechain: row.isSidechain,
            input: m.usage.input_tokens, output: m.usage.output_tokens,
          }, m.id || row.uuid);
        });
      }
    }
    return files;
  },
};
export default source;
