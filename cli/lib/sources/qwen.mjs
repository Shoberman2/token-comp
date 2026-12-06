// Qwen Code records usageMetadata on each assistant entry in its chat journal.
import path from "node:path";
import { exists, home, num, walkJsonl } from "../util.mjs";
import { events, scanJson } from "./shared.mjs";

const source = {
  id: "qwen",
  tool: "Qwen Code",
  where() {
    return [path.join(process.env.QWEN_RUNTIME_DIR || process.env.QWEN_HOME || path.join(home(), ".qwen"), "projects")].filter(exists);
  },
  async read(onEvent) {
    const emit = events(source, onEvent);
    let files = 0;
    for (const dir of source.where()) {
      for (const file of walkJsonl(dir)) {
        const chats = path.dirname(file);
        if (path.basename(chats) !== "chats") continue;
        files++;
        let index = 0;
        await scanJson(file, ['"usageMetadata"'], (d) => {
          const u = d.usageMetadata;
          if (d.type !== "assistant" || !u) return;
          const session = d.sessionId || path.relative(dir, file);
          const cacheRead = num(u.cachedContentTokenCount);
          const prompt = num(u.promptTokenCount);
          const candidates = num(u.candidatesTokenCount);
          const thoughts = num(u.thoughtsTokenCount);
          // OpenAI-compatible responses include thoughts in completion tokens. Gemini reports them separately.
          const included = (u.totalTokenCount === 0 && candidates > 0) ||
            num(u.totalTokenCount) === prompt + candidates && prompt + candidates > 0;
          emit({
            session, time: d.timestamp, model: d.model, cwd: d.cwd || path.dirname(chats),
            input: cacheRead <= prompt ? prompt - cacheRead : prompt, cacheRead,
            output: candidates + (included ? 0 : thoughts), reasoning: thoughts,
          }, d.uuid || d.id || JSON.stringify([session, index++]));
        });
      }
    }
    return files;
  },
};
export default source;
