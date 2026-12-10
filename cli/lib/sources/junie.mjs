// JetBrains Junie's events.jsonl format, including captured LlmResponseMetadataEvent examples:
// https://github.com/junhoyeo/tokscale/blob/e8af7aa8e9101104ce231720feb0c62fc1764b38/crates/tokscale-core/tests/junie.rs
import path from "node:path";
import { exists, home, walkFiles } from "../util.mjs";
import { events, list, scanJson } from "./shared.mjs";

const source = {
  id: "junie",
  tool: "Junie",
  where: () => [path.join(home(), ".junie", "sessions")].filter(exists),
  async read(onEvent) {
    const emit = events(source, onEvent);
    let files = 0;
    for (const dir of source.where()) {
      for (const file of walkFiles(dir, (name) => name === "events.jsonl")) {
        files++;
        const session = path.basename(path.dirname(file));
        await scanJson(file, ['"LlmResponseMetadataEvent"'], (row) => {
          if (row.kind && row.kind !== "SessionA2uxEvent") return;
          const event = row.event?.agentEvent;
          if (event?.kind !== "LlmResponseMetadataEvent") return;
          for (const [index, u] of list(event.modelUsage).entries()) {
            if (!u) continue;
            const usage = {
              time: row.timestampMs, model: u.model, session,
              input: u.inputTokens ?? u.input, output: u.outputTokens ?? u.output,
              cacheRead: u.cacheInputTokens ?? u.cacheReadInputTokens ?? u.cacheRead,
              cacheWrite: u.cacheCreateTokens ?? u.cacheCreationInputTokens ?? u.cacheWrite,
              reasoning: u.reasoningTokens ?? u.reasoningOutputTokens ?? u.thinkingTokens,
              cost: u.cost,
            };
            emit(usage, JSON.stringify([usage, event.agent?.id, index]));
          }
        });
      }
    }
    return files;
  },
};
export default source;
