// Codex: ~/.codex/sessions/**/*.jsonl and archived_sessions (or CODEX_HOME). token_count events
// carry the last call's usage plus the thread's running total, and the account's rate limits.

import path from "node:path";
import { countLogs, readLogs } from "../logcache.mjs";
import { exists, home, num, projectName } from "../util.mjs";

function dirs() {
  const root = process.env.CODEX_HOME || path.join(home(), ".codex");
  return [path.join(root, "sessions"), path.join(root, "archived_sessions")].filter(exists);
}

const source = {
  id: "codex",
  tool: "Codex",
  where: dirs,
  code: import.meta.url,
  needles: ['"token_count"', '"turn_context"', '"session_meta"'],
  start: { model: "gpt-5-codex", project: "", prevTotal: -1, limits: null },
  parse(line, state, file) {
    let d;
    try {
      d = JSON.parse(line);
    } catch {
      return;
    }
    const p = d?.payload;
    if (!p) return;
    if (d.type === "session_meta" && typeof p.cwd === "string" && p.cwd) state.project = projectName(p.cwd);
    if (d.type === "turn_context") {
      if (typeof p.model === "string" && p.model) state.model = p.model;
      if (typeof p.cwd === "string" && p.cwd) state.project = projectName(p.cwd);
      return;
    }
    if (d.type !== "event_msg" || p.type !== "token_count") return;
    const ts = Date.parse(d.timestamp);
    if (!Number.isFinite(ts)) return;
    if (p.rate_limits && !(ts <= state.limits?.ts)) state.limits = { ts, rl: p.rate_limits };
    const info = p.info;
    const last = info?.last_token_usage;
    const total = num(info?.total_token_usage?.total_tokens);
    if (!last) return;
    // Codex repeats a token_count when nothing changed, and forked sessions replay the parent's
    // events, sometimes with new timestamps. A call is identified by the running total it
    // brought the thread to plus its own counts, which a replay keeps.
    if (total && total === state.prevTotal) return;
    state.prevTotal = total || state.prevTotal;
    const key = total
      ? `${total}|${num(last.input_tokens)}|${num(last.cached_input_tokens)}|${num(last.output_tokens)}|${num(last.reasoning_output_tokens)}`
      : `${d.timestamp}|${num(last.total_tokens)}`;
    const cached = num(last.cached_input_tokens);
    const cacheWrite = num(last.cache_write_input_tokens);
    const ev = {
      tool: "Codex",
      ts,
      model: state.model,
      input: Math.max(0, num(last.input_tokens) - cached - cacheWrite),
      output: num(last.output_tokens),
      cacheRead: cached,
      cacheWrite,
      cacheWrite1h: 0,
      reasoning: num(last.reasoning_output_tokens),
      fast: false,
      session: `codex:${file}`,
      project: state.project,
      sidechain: false,
    };
    return [key, ev.input + ev.output + ev.cacheRead + ev.cacheWrite > 0 ? ev : null];
  },
  async read(onEvent, ctx = {}) {
    const logs = await readLogs(source, ctx);
    // Each log keeps its newest plan limits. Like the calls, they count up to a log that can't be read.
    for (const log of logs) {
      if (log instanceof Error) break;
      if (log.state.limits) ctx.onLimits?.("Codex", log.state.limits.ts, log.state.limits.rl);
    }
    return countLogs(source, logs, onEvent);
  },
};
export default source;
