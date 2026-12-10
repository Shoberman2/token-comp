// Older Codebuff chat files can carry dated, directly attached per-turn usage.
// https://ccusage.com/guide/codebuff/
// https://github.com/junhoyeo/tokscale/blob/e8af7aa8e9101104ce231720feb0c62fc1764b38/crates/tokscale-core/tests/codebuff.rs
import path from "node:path";
import { exists, home, num, readJsonFile, walkFiles } from "../util.mjs";
import { events, list } from "./shared.mjs";

const source = {
  id: "codebuff",
  tool: "Codebuff",
  where() {
    const roots = process.env.CODEBUFF_DATA_DIR ? [process.env.CODEBUFF_DATA_DIR] :
      ["manicode", "manicode-dev", "manicode-staging"].map((name) => path.join(home(), ".config", name));
    return roots.map((root) => path.join(root, "projects")).filter(exists);
  },
  async read(onEvent) {
    const emit = events(source, onEvent);
    let files = 0;
    for (const dir of source.where()) {
      for (const file of walkFiles(dir, (name) => name === "chat-messages.json")) {
        files++;
        const folder = path.dirname(file);
        const project = path.dirname(path.dirname(folder));
        const session = JSON.stringify([path.basename(project), path.basename(folder)]);
        for (const [index, row] of list(readJsonFile(file)).entries()) {
          if (!["ai", "assistant"].includes(row?.variant) || row.isComplete === false) continue;
          const m = row.metadata;
          const u = m?.usage ?? m?.codebuff?.usage;
          if (!u) continue;
          const nestedCache = num(u.promptTokensDetails?.cachedTokens ?? u.prompt_tokens_details?.cached_tokens);
          const cacheRead = nestedCache || num(u.cacheReadInputTokens ?? u.cache_read_input_tokens);
          const input = nestedCache ? Math.max(0, num(u.promptTokens ?? u.prompt_tokens ?? u.inputTokens ?? u.input_tokens) - cacheRead) :
            u.inputTokens ?? u.input_tokens ?? u.promptTokens ?? u.prompt_tokens;
          emit({
            session, cwd: project, time: row.timestamp, model: m.model || m.codebuff?.model || u.model,
            input, output: u.outputTokens ?? u.output_tokens ?? u.completionTokens ?? u.completion_tokens,
            cacheRead, cacheWrite: u.cacheCreationInputTokens ?? u.cache_creation_input_tokens,
          }, JSON.stringify([session, row.id ?? index]));
        }
      }
    }
    return files;
  },
};
export default source;
