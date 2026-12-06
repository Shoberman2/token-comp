// Claude Code: ~/.claude/projects/**/*.jsonl (or each folder in CLAUDE_CONFIG_DIR).
// One line per content block of each assistant message, all carrying the call's usage.

import path from "node:path";
import { exists, home, num, projectName, scanLines, walkJsonl } from "../util.mjs";

function dirs() {
  const fromEnv = (process.env.CLAUDE_CONFIG_DIR || "").split(",").map((s) => s.trim()).filter(Boolean);
  const roots = fromEnv.length ? fromEnv : [path.join(home(), ".claude"), path.join(home(), ".config", "claude")];
  return [...new Set(roots.map((r) => path.join(r, "projects")))].filter(exists);
}

export default {
  id: "claude",
  tool: "Claude Code",
  where: dirs,
  async read(onEvent) {
    const seen = new Set();
    let files = 0;
    for (const dir of dirs()) {
      for (const file of walkJsonl(dir)) {
        files++;
        await scanLines(file, ['"usage"'], (line) => {
          let d;
          try {
            d = JSON.parse(line);
          } catch {
            return;
          }
          const msg = d?.message;
          const u = msg?.usage;
          if (d?.type !== "assistant" || !u || !d.timestamp) return;
          // Claude Code writes one line per content block with the same usage, and resumed sessions
          // copy earlier lines into new files.
          const key =
            typeof msg.id === "string" && typeof d.requestId === "string"
              ? `${msg.id}:${d.requestId}`
              : typeof d.uuid === "string"
                ? d.uuid
                : null;
          if (key) {
            if (seen.has(key)) return;
            seen.add(key);
          }
          const ts = Date.parse(d.timestamp);
          if (!Number.isFinite(ts)) return;
          const cacheWrite = num(u.cache_creation_input_tokens);
          const cacheWrite1h = Math.min(cacheWrite, num(u.cache_creation?.ephemeral_1h_input_tokens));
          const ev = {
            tool: "Claude Code",
            ts,
            model: typeof msg.model === "string" && msg.model ? msg.model : "unknown",
            input: num(u.input_tokens),
            output: num(u.output_tokens),
            cacheRead: num(u.cache_read_input_tokens),
            cacheWrite,
            cacheWrite1h,
            reasoning: num(u.output_tokens_details?.thinking_tokens),
            fast: u.speed === "fast",
            session: `claude:${typeof d.sessionId === "string" ? d.sessionId : file}`,
            project: projectName(d.cwd),
            sidechain: d.isSidechain === true,
          };
          if (ev.input + ev.output + ev.cacheRead + ev.cacheWrite > 0 && ev.model !== "<synthetic>") onEvent(ev);
        });
      }
    }
    return files;
  },
};
