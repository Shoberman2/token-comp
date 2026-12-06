// Goose's usage_ledger stores dated model calls. Older session totals lack call dates.
import path from "node:path";
import { appDataDir, dataHome, exists, num, sqliteQuery } from "../util.mjs";
import { events, parseJson } from "./shared.mjs";

const source = {
  id: "goose",
  tool: "Goose",
  where() {
    const root = process.env.GOOSE_PATH_ROOT;
    const dirs = path.isAbsolute(root || "")
      ? [path.join(root, "data")]
      : [path.join(dataHome(), "goose"), path.join(appDataDir(), "goose"),
        path.join(appDataDir(), "Block", "goose", "data"), path.join(appDataDir(), "Block", "goose"),
        path.join(dataHome(), "Block", "goose")];
    const db = dirs.map((dir) => path.join(dir, "sessions", "sessions.db")).find(exists);
    return db ? [db] : [];
  },
  async read(onEvent) {
    const emit = events(source, onEvent);
    const [db] = source.where();
    if (!db) return 0;
    const schema = await sqliteQuery(db, "PRAGMA table_info(usage_ledger)");
    if (!schema?.length) return 0;
    const columns = new Set(schema.map(({ name }) => name));
    const optional = (name) => columns.has(name) ? `l.${name}` : `NULL AS ${name}`;
    const sessionColumns = await sqliteQuery(db, "PRAGMA table_info(sessions)");
    const cwd = sessionColumns?.some(({ name }) => name === "working_dir") ? "s.working_dir" : "NULL";
    const rows = await sqliteQuery(db, `
      SELECT l.id, l.session_id, l.created_timestamp, l.model, l.input_tokens, l.output_tokens,
        s.model_config_json, ${cwd} AS cwd, ${optional("cache_read_tokens")}, ${optional("cache_write_tokens")},
        ${optional("cost")}, ${optional("cost_source")}
      FROM usage_ledger l LEFT JOIN sessions s ON s.id = l.session_id
      WHERE l.created_timestamp > 0
    `);
    for (const r of rows || []) {
      if (r.cost_source === "carried_forward") continue;
      const cacheRead = num(r.cache_read_tokens);
      const cacheWrite = num(r.cache_write_tokens);
      emit({
        session: r.session_id, time: r.created_timestamp, cwd: r.cwd,
        model: r.model || parseJson(r.model_config_json)?.model_name,
        input: Math.max(0, num(r.input_tokens) - cacheRead - cacheWrite), output: r.output_tokens, cacheRead, cacheWrite,
        cost: r.cost_source === "provider_reported" ? r.cost : undefined,
      }, r.id);
    }
    return rows ? 1 : 0;
  },
};
export default source;
