import path from "node:path";
import { dataHome, exists } from "../util.mjs";
import { openCodeRecorder, readOpenCodeDb } from "./opencode-storage.mjs";
import { events } from "./shared.mjs";
import { readTasks, taskDirs } from "./vscode-tasks.mjs";

const classicDirs = () => taskDirs("kilocode.kilo-code");
const dbs = () => [path.join(dataHome(), "kilo", "kilo.db")].filter(exists);
const source = {
  id: "kilocode",
  tool: "Kilo Code",
  where: () => [...classicDirs(), ...dbs()],
  async read(onEvent) {
    const emit = events(source, onEvent);
    const record = openCodeRecorder(emit);
    let files = readTasks(classicDirs(), emit);
    for (const db of dbs()) if (await readOpenCodeDb(db, record)) files++;
    return files;
  },
};
export default source;
