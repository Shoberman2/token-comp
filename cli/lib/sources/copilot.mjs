// Copilot CLI's persisted usage records and VS Code's chat request journal.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { appDataDir, exists, home, num, readJsonFile, sqliteQuery, toMs, walkFiles } from "../util.mjs";
import { events, list, scanJson } from "./shared.mjs";

function cliRoot() {
  return process.env.COPILOT_HOME || path.join(home(), ".copilot");
}

function editorRoots() {
  return [
    ...["Code", "Code - Insiders", "VSCodium"].map((name) => path.join(appDataDir(), name, "User")),
    ...[".vscode-server", ".vscode-server-insiders"].map((name) => path.join(home(), name, "data", "User")),
  ].flatMap((user) => ["workspaceStorage", "globalStorage/emptyWindowChatSessions"].map((name) => path.join(user, name))).filter(exists);
}

function usage(u) {
  const cacheRead = num(u.cacheReadTokens);
  const cacheWrite = num(u.cacheWriteTokens);
  return {
    input: Math.max(0, num(u.inputTokens) - cacheRead - cacheWrite),
    output: num(u.outputTokens), cacheRead, cacheWrite, reasoning: num(u.reasoningTokens),
  };
}

async function readCli(emit) {
  const root = cliRoot();
  const db = path.join(root, "session-store.db");
  let files = 0;
  const persisted = new Map();
  // The same usage can be in the database and the CLI's events journal. Match
  // one-to-one on session, counters and second, since SQLite can omit fractional seconds.
  const signature = (row) => JSON.stringify([row.session, Math.floor(toMs(row.time) / 1000),
    row.input, row.output, row.cacheRead, row.cacheWrite, row.reasoning]);
  if (exists(db)) {
    const rows = await sqliteQuery(db, `
      SELECT e.id, e.session_id, e.model, e.copilot_usage_model, e.input_tokens,
        e.output_tokens, e.cache_read_tokens, e.cache_write_tokens, e.reasoning_tokens,
        e.created_at, s.cwd FROM assistant_usage_events e LEFT JOIN sessions s ON s.id = e.session_id
    `);
    if (rows) files++;
    for (const r of rows || []) {
      if (!r.session_id || !toMs(r.created_at)) continue;
      const row = {
        ...usage({ inputTokens: r.input_tokens, outputTokens: r.output_tokens, cacheReadTokens: r.cache_read_tokens,
          cacheWriteTokens: r.cache_write_tokens, reasoningTokens: r.reasoning_tokens }),
        session: r.session_id, time: r.created_at, model: r.copilot_usage_model || r.model, cwd: r.cwd,
      };
      const key = signature(row);
      persisted.set(key, (persisted.get(key) || 0) + 1);
      emit(row, `db:${r.id}`);
    }
  }
  const seen = new Set();
  for (const file of walkFiles(path.join(root, "session-state"), (name) => name === "events.jsonl")) {
    files++;
    let session = path.basename(path.dirname(file));
    let cwd;
    let model;
    let index = 0;
    await scanJson(file, ['"session.start"', '"session.resume"', '"session.model_change"', '"session.usage_record"'], (d) => {
      const p = d.data;
      if (d.type === "session.start" || d.type === "session.resume") {
        session = p?.sessionId || session;
        cwd = p?.context?.cwd || cwd;
        model = p?.model || model;
      }
      if (d.type === "session.model_change") model = p?.newModel || model;
      if (d.type !== "session.usage_record" || !p?.usage) return;
      const u = p.usage;
      const row = { ...usage(u), session, cwd, time: d.timestamp, model: u.model || u.copilot_usage_model || model };
      const id = JSON.stringify([session, d.id ?? index++]);
      if (!toMs(row.time) || seen.has(id)) return;
      seen.add(id);
      const key = signature(row);
      const overlap = persisted.get(key);
      if (overlap) persisted.set(key, overlap - 1);
      else emit(row);
    });
  }
  return files;
}

function metadata(m) {
  return {
    promptTokens: m?.promptTokens,
    outputTokens: m?.outputTokens,
    resolvedModel: m?.resolvedModel,
    reasoning: list(m?.toolCallRounds).reduce((n, round) => n + num(round?.thinking?.tokens), 0),
  };
}

function request(r) {
  return {
    requestId: r?.requestId,
    timestamp: r?.timestamp,
    modelId: r?.modelId,
    promptTokens: r?.promptTokens,
    completionTokens: r?.completionTokens,
    metadata: metadata(r?.result?.metadata),
  };
}

function workspace(file) {
  const data = readJsonFile(path.join(path.dirname(file), "..", "workspace.json"));
  try {
    return fileURLToPath(data?.folder || data?.workspace);
  } catch {
    return undefined;
  }
}

async function readEditor(emit) {
  let files = 0;
  for (const dir of editorRoots()) {
    for (const file of walkFiles(dir, (name, file) => /\.jsonl?$/.test(name) &&
      ["chatSessions", "emptyWindowChatSessions"].includes(path.basename(path.dirname(file))))) {
      files++;
      let requests = [];
      if (file.endsWith(".json")) {
        requests = list(readJsonFile(file)?.requests).map(request);
      } else {
        await scanJson(file, ['"requests"'], (d) => {
          const [scope, index, field, subfield, key] = list(d.k);
          if (d.kind === 0) requests = list(d.v?.requests).map(request);
          if (d.kind === 2 && scope === "requests" && index === undefined) {
            for (const r of list(d.v)) requests.push(request(r));
          }
          if (d.kind !== 1 || scope !== "requests" || !Number.isInteger(index) || !requests[index]) return;
          if (field === undefined) requests[index] = request(d.v);
          else if (["requestId", "timestamp", "modelId", "promptTokens", "completionTokens"].includes(field)) {
            requests[index][field] = d.v;
          } else if (field === "result") {
            if (subfield === undefined) requests[index].metadata = metadata(d.v?.metadata);
            else if (subfield === "metadata" && key === undefined) requests[index].metadata = metadata(d.v);
            else if (subfield === "metadata" && ["promptTokens", "outputTokens", "resolvedModel"].includes(key)) {
              requests[index].metadata[key] = d.v;
            }
          }
        });
      }
      const session = path.basename(file).replace(/\.jsonl?$/, "");
      const cwd = workspace(file);
      for (const r of requests) {
        const m = r.metadata;
        const copilotModel = typeof r.modelId === "string" && r.modelId.startsWith("copilot/");
        if (typeof m.resolvedModel !== "string" && !copilotModel) continue;
        emit({
          session, cwd, time: r.timestamp, model: m.resolvedModel || r.modelId,
          input: r.promptTokens ?? m.promptTokens, output: r.completionTokens ?? m.outputTokens, reasoning: m.reasoning,
        }, JSON.stringify(["editor", session, r.requestId || r.timestamp]));
      }
    }
  }
  return files;
}

const source = {
  id: "copilot",
  tool: "GitHub Copilot",
  where: () => [path.join(cliRoot(), "session-state"), path.join(cliRoot(), "session-store.db"), ...editorRoots()].filter(exists),
  async read(onEvent) {
    const emit = events(source, onEvent);
    return await readCli(emit) + await readEditor(emit);
  },
};
export default source;
