// Native OpenClaw transcripts and assistant events in its agent DB.
import path from "node:path";
import * as zlib from "node:zlib";
import { exists, home, sqliteQuery, toMs, walkFiles, walkJsonl } from "../util.mjs";
import codex from "./codex.mjs";
import { camelUsage, events, parseJson, scanJson } from "./shared.mjs";

const maxEventBytes = 4 * 1024 * 1024;

function decodeEvent(row) {
  if (!row.compressed) return parseJson(row.event_json);
  try {
    const bytes = zlib.zstdDecompressSync(Buffer.from(row.compressed, "hex"), { maxOutputLength: maxEventBytes });
    return parseJson(bytes.toString("utf8"));
  } catch {
    return null;
  }
}

const source = {
  id: "openclaw",
  tool: "OpenClaw",
  where() {
    const root = process.env.OPENCLAW_STATE_DIR || path.join(process.env.OPENCLAW_HOME || home(), ".openclaw");
    return [path.join(root, "agents")].filter(exists);
  },
  async read(onEvent) {
    const emit = events(source, onEvent);
    let files = 0;
    let codexThreads;
    const record = (d, session, context, fallbackTime) => {
      if (d.type === "model_change") context.model = d.modelId;
      if (d.type === "custom" && d.customType === "model-snapshot") context.model = d.data?.modelId;
      const m = d.message;
      if (d.type !== "message" || m?.role !== "assistant" || !m.usage || m.api === "openclaw-transcript") return;
      const mirror = typeof m.idempotencyKey === "string" && m.idempotencyKey.match(/^codex-app-server:([^:]+)/);
      if (mirror) {
        codexThreads ??= new Set(codex.where().flatMap((dir) => walkJsonl(dir))
          .map((file) => path.basename(file).match(/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\.jsonl$/i)?.[1])
          .filter(Boolean));
        if (codexThreads.has(mirror[1])) return;
      }
      if (m.model) context.model = m.model;
      const time = m.timestamp || d.timestamp || fallbackTime;
      const usage = camelUsage(m.usage);
      const key = m.idempotencyKey || (d.id && JSON.stringify([
        d.id, toMs(m.timestamp || d.timestamp), usage.input, usage.output, usage.cacheRead, usage.cacheWrite,
      ]));
      emit({ ...usage, session, time, model: m.model || context.model, cwd: context.cwd }, key);
    };
    for (const dir of source.where()) {
      for (const file of walkFiles(dir, (name, file) =>
        /\.jsonl(?:\.reset\..+)?$/.test(name) && path.basename(path.dirname(file)) === "sessions")) {
        files++;
        let session = path.basename(file).split(".jsonl")[0];
        const context = {};
        await scanJson(file, ['"session"', '"usage"', '"model_change"', '"model-snapshot"'], (d) => {
          if (d.type === "session") {
            session = d.id || session;
            context.cwd = d.cwd;
          }
          record(d, session, context);
        });
      }
      for (const file of walkFiles(dir, (name) => /^(?:incognito-)?openclaw-agent\.sqlite$/.test(name))) {
        const columns = await sqliteQuery(file, "PRAGMA table_info(transcript_events)");
        if (!columns?.length) continue;
        const compressed = typeof zlib.zstdDecompressSync === "function" && columns.some((c) => c.name === "event_zstd");
        const actor = compressed && columns.some((c) => c.name === "message_role")
          ? "AND (message_role IS NULL OR message_role = 'assistant')" : "";
        const rows = await sqliteQuery(file, `
          SELECT session_id, created_at, event_json, ${compressed ? "hex(event_zstd)" : "NULL"} AS compressed
          FROM transcript_events
          WHERE instr(event_json, '"usage"') OR instr(event_json, '"model_change"') OR instr(event_json, '"model-snapshot"')
            ${compressed ? `OR (event_json IS NULL AND length(event_zstd) BETWEEN 1 AND ${maxEventBytes} ${actor})` : ""}
          ORDER BY session_id, seq
        `);
        if (!rows) continue;
        files++;
        let session;
        let context;
        for (const row of rows) {
          if (session !== row.session_id) {
            session = row.session_id;
            context = {};
          }
          const d = decodeEvent(row);
          if (d) record(d, session, context, row.created_at);
        }
      }
    }
    return files;
  },
};
export default source;
