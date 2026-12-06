// Codex: ~/.codex/sessions/**/*.jsonl and archived_sessions (or CODEX_HOME). token_count events
// carry the last call's usage plus the thread's running total, and the account's rate limits.

import path from "node:path";
import { exists, home, num, projectName, scanLines, walkJsonl } from "../util.mjs";

function dirs() {
  const root = process.env.CODEX_HOME || path.join(home(), ".codex");
  return [path.join(root, "sessions"), path.join(root, "archived_sessions")].filter(exists);
}

export default {
  id: "codex",
  tool: "Codex",
  where: dirs,
  async read(onEvent, ctx = {}) {
    const onLimits = ctx.onLimits || (() => {});
    const seen = new Set();
    let files = 0;
    for (const dir of dirs()) {
      for (const file of walkJsonl(dir)) {
        files++;
        let model = "gpt-5-codex";
        let project = "";
        let prevTotal = -1;
        await scanLines(file, ['"token_count"', '"turn_context"', '"session_meta"'], (line) => {
          let d;
          try {
            d = JSON.parse(line);
          } catch {
            return;
          }
          const p = d?.payload;
          if (!p) return;
          if (d.type === "session_meta" && typeof p.cwd === "string" && p.cwd) project = projectName(p.cwd);
          if (d.type === "turn_context") {
            if (typeof p.model === "string" && p.model) model = p.model;
            if (typeof p.cwd === "string" && p.cwd) project = projectName(p.cwd);
            return;
          }
          if (d.type !== "event_msg" || p.type !== "token_count") return;
          const ts = Date.parse(d.timestamp);
          if (!Number.isFinite(ts)) return;
          if (p.rate_limits) onLimits("Codex", ts, p.rate_limits);
          const info = p.info;
          const last = info?.last_token_usage;
          const total = num(info?.total_token_usage?.total_tokens);
          if (!last) return;
          // Codex repeats a token_count when nothing changed, and forked sessions replay the parent's
          // events, sometimes with new timestamps. A call is identified by the running total it
          // brought the thread to plus its own counts, which a replay keeps.
          if (total && total === prevTotal) return;
          prevTotal = total || prevTotal;
          const key = total
            ? `${total}|${num(last.input_tokens)}|${num(last.cached_input_tokens)}|${num(last.output_tokens)}|${num(last.reasoning_output_tokens)}`
            : `${d.timestamp}|${num(last.total_tokens)}`;
          if (seen.has(key)) return;
          seen.add(key);
          const cached = num(last.cached_input_tokens);
          const cacheWrite = num(last.cache_write_input_tokens);
          const ev = {
            tool: "Codex",
            ts,
            model,
            input: Math.max(0, num(last.input_tokens) - cached - cacheWrite),
            output: num(last.output_tokens),
            cacheRead: cached,
            cacheWrite,
            cacheWrite1h: 0,
            reasoning: num(last.reasoning_output_tokens),
            fast: false,
            session: `codex:${file}`,
            project,
            sidechain: false,
          };
          if (ev.input + ev.output + ev.cacheRead + ev.cacheWrite > 0) onEvent(ev);
        });
      }
    }
    return files;
  },
};
