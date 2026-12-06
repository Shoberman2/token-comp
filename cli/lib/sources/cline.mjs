import path from "node:path";
import { exists, home, num, readJsonFile, walkFiles } from "../util.mjs";
import { events, list } from "./shared.mjs";
import { readTasks, taskDirs } from "./vscode-tasks.mjs";

function cliDirs() {
  const base = process.env.CLINE_DATA_DIR?.trim() || path.join(process.env.CLINE_DIR?.trim() || path.join(home(), ".cline"), "data");
  return [process.env.CLINE_SESSION_DATA_DIR?.trim() || path.join(base, "sessions")].filter(exists);
}

const source = {
  id: "cline",
  tool: "Cline",
  where: () => [...taskDirs("saoudrizwan.claude-dev"), ...cliDirs()],
  read(onEvent) {
    const emit = events(source, onEvent);
    let files = readTasks(taskDirs("saoudrizwan.claude-dev"), emit, true);
    for (const dir of cliDirs()) {
      for (const file of walkFiles(dir, (name) => name.endsWith(".messages.json"))) {
        files++;
        const d = readJsonFile(file);
        if (!d) continue;
        const manifest = readJsonFile(file.replace(/\.messages\.json$/, ".json"));
        const session = d.sessionId || manifest?.session_id || path.basename(path.dirname(file));
        let model = manifest?.model;
        for (const [index, m] of list(d.messages).entries()) {
          if (m?.role !== "assistant") continue;
          model = m.modelInfo?.id || model;
          const u = m.metrics;
          if (!u) continue;
          const cacheRead = num(u.cacheReadTokens);
          const cacheWrite = num(u.cacheWriteTokens);
          emit({
            session, model, time: m.ts, cwd: manifest?.workspace_root || manifest?.cwd,
            input: Math.max(0, num(u.inputTokens) - cacheRead - cacheWrite),
            output: u.outputTokens, cacheRead, cacheWrite, cost: u.cost,
          }, JSON.stringify(["cli", session, m.id ?? index]));
        }
      }
    }
    return files;
  },
};
export default source;
