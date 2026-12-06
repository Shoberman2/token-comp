// Classic Cline, Roo and Kilo share the persisted VS Code task format.
import path from "node:path";
import { appDataDir, exists, home, num, readJsonFile, toMs, walkFiles } from "../util.mjs";
import { list, parseJson } from "./shared.mjs";

const editors = ["Code", "Code - Insiders", "VSCodium", "Cursor", "Windsurf", "Trae", "Kiro"];
const servers = [".vscode-server", ".vscode-server-insiders", ".vscodium-server", ".cursor-server"];

export function taskDirs(extension) {
  const userDirs = [
    ...editors.map((editor) => path.join(appDataDir(), editor, "User")),
    ...servers.map((server) => path.join(home(), server, "data", "User")),
  ];
  return userDirs.map((dir) => path.join(dir, "globalStorage", extension, "tasks")).filter(exists);
}

export function readTasks(dirs, emit, netInput = false) {
  let files = 0;
  for (const dir of dirs) {
    for (const file of walkFiles(dir, (name) => name === "ui_messages.json")) {
      files++;
      const task = path.dirname(file);
      const session = path.basename(task);
      for (const row of list(readJsonFile(file))) {
        if (row?.type !== "say" || row.say !== "api_req_started") continue;
        const time = toMs(row.ts);
        const u = parseJson(row.text);
        if (!u || !time) continue;
        const cacheRead = num(u.cacheReads);
        const cacheWrite = num(u.cacheWrites);
        // Roo 3.29.5 started storing gross input for both protocols. Older Anthropic
        // rows and classic Cline retain independent uncached input and cache fields.
        const gross = !netInput && (time >= 1762041600000 || /(?:^|\/)openai$/i.test(u.apiProtocol || ""));
        emit({
          time, model: row.modelInfo?.modelId, session, cwd: row.cwd,
          input: Math.max(0, num(u.tokensIn) - (gross ? cacheRead + cacheWrite : 0)),
          output: u.tokensOut, cacheRead, cacheWrite, cost: u.cost,
        }, JSON.stringify(["task", session, time]));
      }
    }
  }
  return files;
}
