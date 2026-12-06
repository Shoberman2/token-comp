// Grok Build (xAI's coding CLI): ~/.grok/sessions/<encoded cwd>/<session id>/usage.json.
// Each file lists the session's turns with their end time and usage per model. Input includes
// cached reads, and cost comes in ticks of 1/10,000,000,000 USD.

import path from "node:path";
import { exists, home, num, readJsonFile, toMs, walkFiles } from "../util.mjs";

function dirs() {
  return [path.join(home(), ".grok", "sessions")].filter(exists);
}

function projectFromDir(file) {
  const encoded = path.basename(path.dirname(path.dirname(file)));
  try {
    return path.basename(decodeURIComponent(encoded).replace(/[\\/]+$/, ""));
  } catch {
    return "";
  }
}

export default {
  id: "grok",
  tool: "Grok Build",
  where: dirs,
  async read(onEvent) {
    const seen = new Set();
    let files = 0;
    for (const dir of dirs()) {
      for (const file of walkFiles(dir, (name) => name === "usage.json")) {
        const d = readJsonFile(file);
        if (!d || !Array.isArray(d.turns)) continue;
        files++;
        const sessionId = typeof d.sessionId === "string" && d.sessionId ? d.sessionId : file;
        const project = projectFromDir(file);
        for (const turn of d.turns) {
          const ts = toMs(turn?.endedAt);
          if (!ts) continue;
          const perModel =
            turn.modelUsage && typeof turn.modelUsage === "object" && Object.keys(turn.modelUsage).length
              ? Object.entries(turn.modelUsage)
              : [[turn.primaryModelId || d.session?.primaryModelId || "grok", turn]];
          for (const [model, u] of perModel) {
            if (!u || typeof u !== "object") continue;
            const key = `${sessionId}|${turn.turnNumber ?? ts}|${model}`;
            if (seen.has(key)) continue;
            seen.add(key);
            const cacheRead = num(u.cachedReadTokens);
            const cacheWrite = num(u.cacheCreationTokens);
            const output = num(u.outputTokens);
            const ticks = num(u.costUsdTicks);
            const ev = {
              tool: "Grok Build",
              ts,
              model: typeof model === "string" && model ? model : "grok",
              input: Math.max(0, num(u.inputTokens) - cacheRead - cacheWrite),
              output,
              cacheRead,
              cacheWrite,
              cacheWrite1h: 0,
              reasoning: Math.min(output, num(u.reasoningTokens)),
              fast: false,
              session: `grok:${sessionId}`,
              project,
              sidechain: false,
            };
            if (ticks) ev.cost = ticks / 1e10;
            if (ev.input + ev.output + ev.cacheRead + ev.cacheWrite > 0) onEvent(ev);
          }
        }
      }
    }
    return files;
  },
};
