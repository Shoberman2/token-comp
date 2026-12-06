// The latest Kilo backend inherits OpenCode's message schema.
import path from "node:path";
import { num, sqliteQuery, toMs, walkJsonl } from "../util.mjs";
import claude from "./claude.mjs";
import { list, parseJson } from "./shared.mjs";

export function openCodeRecorder(emit) {
  const messages = new Set();
  const originals = new Map();
  let claudeSessions;
  return (d, id, session, cwd, v2 = false) => {
    const u = d?.tokens;
    const time = toMs(d?.time?.created);
    if (!time || !u || !id || !session || messages.has(id)) return;
    const provider = d.providerID || d.model?.providerID;
    const native = d.native?.sessionID || d.providerMetadata?.native?.sessionID ||
      list(d.content).find((part) => part?.native?.sessionID)?.native.sessionID;
    if (provider === "claude-agent" && native) {
      claudeSessions ??= new Set(claude.where().flatMap((dir) => walkJsonl(dir))
        .map((file) => path.basename(file, ".jsonl")));
      if (claudeSessions.has(native)) return;
    }

    const model = d.modelID || d.model?.id;
    const input = num(u.input);
    const output = num(u.output);
    const reasoning = num(u.reasoning);
    const cacheRead = num(u.cache?.read);
    const cacheWrite = num(u.cache?.write);
    if (!(input + output + cacheRead + cacheWrite + reasoning)) return;
    // The v2 schema stores visible output. In older schemas an explicitly
    // reported total can show the provider included reasoning in output.
    const included = !v2 && num(u.total) > 0 && num(u.total) === input + output + cacheRead + cacheWrite;
    const billedOutput = output + (included ? 0 : reasoning);
    // OpenCode forks assign fresh IDs but preserve the original call clocks and counts.
    const fingerprint = JSON.stringify([time, toMs(d.time.completed), model, provider,
      d.agent, input, billedOutput, cacheRead, cacheWrite, reasoning]);
    const original = originals.get(fingerprint);
    messages.add(id);
    if (original && original !== session) return;
    originals.set(fingerprint, session);
    emit({ session, time, cwd: d.path?.root || cwd, model, input, output: billedOutput,
      cacheRead, cacheWrite, reasoning, cost: d.cost });
  };
}

export async function readOpenCodeDb(db, record) {
  const schema = await sqliteQuery(db, "SELECT name FROM sqlite_master WHERE type='table' AND name IN ('session_message', 'message', 'session', 'session_v2')");
  if (!schema) return false;
  const tables = new Set(schema.map(({ name }) => name));
  for (const table of ["session_message", "message"]) {
    if (!tables.has(table)) continue;
    const v2 = table === "session_message";
    const sessions = v2 && tables.has("session_v2") ? "session_v2" : "session";
    const columns = tables.has(sessions) ? await sqliteQuery(db, `PRAGMA table_info(${sessions})`) : [];
    const hasDirectory = columns?.some(({ name }) => name === "directory");
    // Only the native Claude provider's content envelope carries a transcript ID.
    // Project other rows down to usage metadata inside SQLite.
    const rows = await sqliteQuery(db, `
      SELECT m.id, m.session_id, ${hasDirectory ? "s.directory" : "NULL"} AS cwd,
        CASE WHEN COALESCE(json_extract(m.data, '$.providerID'), json_extract(m.data, '$.model.providerID')) = 'claude-agent'
        THEN m.data ELSE json_object(
          'modelID', json_extract(m.data, '$.modelID'), 'model', json_extract(m.data, '$.model'),
          'providerID', json_extract(m.data, '$.providerID'), 'cost', json_extract(m.data, '$.cost'),
          'time', json_extract(m.data, '$.time'), 'path', json_extract(m.data, '$.path'),
          'agent', json_extract(m.data, '$.agent'), 'tokens', json_extract(m.data, '$.tokens')
        ) END AS data
      FROM ${table} m ${hasDirectory ? `LEFT JOIN ${sessions} s ON s.id = m.session_id` : ""}
      WHERE CASE WHEN json_valid(m.data) THEN
        json_type(m.data, '$.tokens') = 'object' AND ${v2 ? "m.type = 'assistant'" : "json_extract(m.data, '$.role') = 'assistant'"}
      END
    `);
    for (const row of rows || []) record(parseJson(row.data), row.id, row.session_id, row.cwd, v2);
  }
  return tables.has("message") || tables.has("session_message");
}
