// Gemini CLI's ChatRecordingService keeps a legacy JSON snapshot or a JSONL journal.
import path from "node:path";
import { exists, home, num, readJsonFile, walkFiles } from "../util.mjs";
import { events, list, scanJson } from "./shared.mjs";

const source = {
  id: "gemini",
  tool: "Gemini CLI",
  where() {
    const base = process.env.GEMINI_CLI_HOME || home();
    return [path.join(base, ".gemini", "tmp"), path.join(base, ".cache", ".gemini", "tmp")].filter(exists);
  },
  async read(onEvent) {
    const emit = events(source, onEvent);
    let files = 0;
    for (const dir of source.where()) {
      for (const file of walkFiles(dir, (name, file) =>
        /^session-.*\.jsonl?$/.test(name) && path.basename(path.dirname(file)) === "chats")) {
        files++;
        let session = file;
        let cwd;
        let sidechain = false;
        const record = (m, index) => {
          if (m?.type !== "gemini" || !m.tokens) return;
          const u = m.tokens;
          const prompt = num(u.input);
          const cacheRead = num(u.cached);
          const reasoning = num(u.thoughts);
          const tool = num(u.tool);
          const visible = num(u.output);
          const overlap = num(u.total) === prompt + cacheRead + visible + reasoning + tool ? 0 : cacheRead;
          emit({
            time: m.timestamp, model: m.model, session, cwd, sidechain,
            input: Math.max(0, prompt - overlap) + tool,
            output: visible + reasoning, cacheRead, reasoning,
          }, m.id || JSON.stringify([session, index]));
        };
        const metadata = (d) => {
          session = d.sessionId || session;
          cwd = list(d.directories)[0] || cwd;
          sidechain = d.kind === "subagent" || sidechain;
        };
        if (file.endsWith(".jsonl")) {
          let index = 0;
          await scanJson(file, ['"sessionId"', '"tokens"', '"$set"'], (d) => {
            if (d.sessionId || d.$set) metadata(d.$set || d);
            record(d, index++);
          });
        } else {
          const d = readJsonFile(file);
          if (!d) continue;
          metadata(d);
          list(d.messages).forEach(record);
        }
      }
    }
    return files;
  },
};
export default source;
