// Legacy Kimi CLI StatusUpdate snapshots and Kimi Code's per-step usage.record events.
import path from "node:path";
import { exists, home, num, readJsonFile, toMs, walkFiles } from "../util.mjs";
import { events, scanJson } from "./shared.mjs";

function roots() {
  return [process.env.KIMI_SHARE_DIR || path.join(home(), ".kimi"), process.env.KIMI_CODE_HOME || path.join(home(), ".kimi-code")];
}

const source = {
  id: "kimi",
  tool: "Kimi CLI",
  where: () => roots().map((root) => path.join(root, "sessions")).filter(exists),
  async read(onEvent) {
    const emit = events(source, onEvent);
    let files = 0;
    for (const dir of source.where()) {
      const config = readJsonFile(path.join(dir, "..", "config.json"));
      const workspaces = readJsonFile(path.join(dir, "..", "workspaces.json"))?.workspaces;
      const snapshots = new Map();
      for (const file of walkFiles(dir, (name) => name === "wire.jsonl")) {
        files++;
        const parent = path.dirname(file);
        const agent = path.basename(parent);
        const modern = path.basename(path.dirname(parent)) === "agents";
        const sessionDir = path.dirname(path.dirname(parent));
        const session = modern ? path.basename(sessionDir) : agent;
        const workspace = path.basename(path.dirname(sessionDir));
        const cwd = modern && workspaces?.[workspace]?.root;
        let requestModel;
        let requestStep;
        await scanJson(file, ['"StatusUpdate"', '"usage.record"', '"llm.request"'], (d) => {
          if (modern && d.agentId && d.agentId !== agent) return;
          if (modern && d.type === "llm.request") {
            requestModel = d.model;
            requestStep = d.turnStep;
          }
          const modernUsage = modern && d.type === "usage.record" && d.usageScope === "turn";
          const legacyUsage = !modern && d.message?.type === "StatusUpdate";
          const p = d.message?.payload;
          const u = modernUsage ? d.usage : legacyUsage ? p?.token_usage : null;
          const time = toMs(modern ? d.time : d.timestamp);
          if (!u || !time) return;
          const model = (modern ? requestModel || d.model : config?.model) || "kimi-for-coding";
          const row = {
            session, model, time, cwd, input: u.inputOther ?? u.input_other, output: u.output,
            cacheRead: u.inputCacheRead ?? u.input_cache_read, cacheWrite: u.inputCacheCreation ?? u.input_cache_creation,
          };
          const step = d.turnStep || requestStep;
          if (modern) {
            requestStep = undefined;
            emit(row, JSON.stringify([session, agent, step ?? time, step ? null : row]));
          } else {
            const key = JSON.stringify([session, p.message_id || [time, row]]);
            const total = num(row.input) + num(row.output) + num(row.cacheRead) + num(row.cacheWrite);
            const prior = snapshots.get(key);
            if (!prior || total > prior.total || total === prior.total && time > prior.row.time) {
              snapshots.set(key, { row, total });
            }
          }
        });
      }
      for (const [key, { row }] of snapshots) emit(row, key);
    }
    return files;
  },
};
export default source;
