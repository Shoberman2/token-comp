// Amp threads may contain both a usage ledger and assistant usage snapshots.
import path from "node:path";
import { dataHome, exists, home, num, readJsonFile, toMs, walkFiles } from "../util.mjs";
import { events, list } from "./shared.mjs";

const source = {
  id: "amp",
  tool: "Amp",
  where() {
    return [...new Set([dataHome(), path.join(home(), ".local", "share")]
      .map((root) => path.join(root, "amp", "threads")))].filter(exists);
  },
  async read(onEvent) {
    const emit = events(source, onEvent);
    let files = 0;
    for (const dir of source.where()) {
      for (const file of walkFiles(dir, (name) => /^T-.*\.json$/.test(name))) {
        files++;
        const d = readJsonFile(file);
        if (!d) continue;
        const session = d.id || path.basename(file, ".json");
        const cwd = d.cwd;
        const matched = new Set();
        const unlinked = new Map();
        const ledgerKeys = new Set();
        const ledger = list(d.usageLedger?.events);
        for (const [index, entry] of ledger.entries()) {
          if (!entry?.tokens || !toMs(entry.timestamp)) continue;
          const u = entry.tokens;
          const tokens = [num(u.input), num(u.output), num(u.cacheReadInputTokens), num(u.cacheCreationInputTokens)];
          if (!tokens.some(Boolean)) continue;
          const key = JSON.stringify([session, "ledger", entry.id ?? [
            entry.timestamp, entry.model, entry.fromMessageId, entry.toMessageId, entry.operationType,
            tokens, entry.toMessageId == null ? index : null,
          ]]);
          if (ledgerKeys.has(key)) continue;
          ledgerKeys.add(key);
          if (entry.toMessageId == null) {
            const usageKey = JSON.stringify([entry.model, ...tokens]);
            unlinked.set(usageKey, (unlinked.get(usageKey) || 0) + 1);
          } else {
            matched.add(entry.toMessageId);
          }
          emit({
            session, cwd, time: entry.timestamp, model: entry.model, input: u.input, output: u.output,
            cacheRead: u.cacheReadInputTokens, cacheWrite: u.cacheCreationInputTokens,
          }, key);
        }
        for (const [index, m] of list(d.messages).entries()) {
          if (m?.role !== "assistant" || !m.usage || matched.has(m.messageId)) continue;
          const u = m.usage;
          const usageKey = JSON.stringify([u.model, num(u.inputTokens), num(u.outputTokens),
            num(u.cacheReadInputTokens), num(u.cacheCreationInputTokens)]);
          const equivalent = unlinked.get(usageKey);
          if (equivalent) {
            unlinked.set(usageKey, equivalent - 1);
            continue;
          }
          emit({
            session, cwd, time: u.timestamp || m.timestamp, model: u.model,
            input: u.inputTokens, output: u.outputTokens,
            cacheRead: u.cacheReadInputTokens, cacheWrite: u.cacheCreationInputTokens,
          }, JSON.stringify([session, "message", m.messageId ?? index]));
        }
      }
    }
    return files;
  },
};
export default source;
