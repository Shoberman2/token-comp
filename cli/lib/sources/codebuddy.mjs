// Tencent CodeBuddy CLI/WebUI transcript schema and usage fixtures:
// https://github.com/junhoyeo/tokscale/blob/e8af7aa8e9101104ce231720feb0c62fc1764b38/crates/tokscale-core/src/sessions/codebuddy.rs
// Only count cached input when a measured total or an explicit cache-miss count resolves its accounting.
import path from "node:path";
import { exists, home, num, walkJsonl } from "../util.mjs";
import { events, scanJson } from "./shared.mjs";

function tokenCounts(u) {
  const input = num(u.input_tokens ?? u.inputTokens ?? u.prompt_tokens);
  const output = num(u.output_tokens ?? u.outputTokens ?? u.completion_tokens);
  const cacheRead = num(u.cache_read_input_tokens ?? u.cacheReadInputTokens ?? u.cacheTokens ?? u.prompt_cache_hit_tokens ?? u.cached_tokens);
  const cacheWrite = num(u.cache_creation_input_tokens ?? u.cacheCreationInputTokens ?? u.cachedWriteTokens ?? u.prompt_cache_write_tokens);
  const reasoning = num(u.reasoningTokens ?? u.completion_thinking_tokens ?? u.completionThinkingTokens);
  const miss = u.cachedMissTokens ?? u.cacheMissTokens;
  const total = num(u.total_tokens ?? u.totalTokens);
  if (miss != null) return { input: num(miss), output, cacheRead, cacheWrite, reasoning };
  if (!cacheRead && !cacheWrite) return { input, output, reasoning };
  if (!cacheWrite && total === input + output && input >= cacheRead) {
    return { input: input - cacheRead, output, cacheRead, cacheWrite, reasoning };
  }
  if (total === input + output + cacheRead + cacheWrite) {
    return { input, output, cacheRead, cacheWrite, reasoning };
  }
  return null;
}

const source = {
  id: "codebuddy",
  tool: "CodeBuddy",
  where: () => [path.join(home(), ".codebuddy", "projects")].filter(exists),
  async read(onEvent) {
    const emit = events(source, onEvent);
    const calls = new Map();
    let files = 0;
    for (const dir of source.where()) {
      for (const file of walkJsonl(dir)) {
        files++;
        await scanJson(file, ['"usage"', '"rawUsage"'], (row) => {
          const assistant = row.type === "message" && row.role === "assistant";
          if (!assistant && row.type !== "function_call") return;
          if (row.status && row.status !== "completed") return;
          const provider = row.providerData;
          const u = row.message?.usage ?? provider?.usage ?? provider?.rawUsage;
          const usage = u && tokenCounts(u);
          if (!usage || !row.timestamp) return;
          const session = row.sessionId || path.basename(file, ".jsonl");
          const event = {
            ...usage, time: row.timestamp, model: provider?.model || provider?.requestModelId || row.message?.model,
            session, cwd: row.cwd,
          };
          const id = provider?.messageId || provider?.traceId || row.id;
          if (!id) return;
          const key = JSON.stringify([session, id]);
          const total = usage.input + usage.output + (usage.cacheRead ?? 0) + (usage.cacheWrite ?? 0);
          if (total > (calls.get(key)?.total ?? 0)) calls.set(key, { event, total });
        });
      }
    }
    for (const { event } of calls.values()) emit(event);
    return files;
  },
};
export default source;
