// Shared helpers for the readers in ./sources. No dependencies.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";

// Every reader finds its tool's files from here, so tests can point all of them at a fixture
// folder with AITOKENMAXXING_HOME.
export function home() {
  return process.env.AITOKENMAXXING_HOME || os.homedir();
}

// Where desktop apps keep their data: ~/Library/Application Support on macOS, %APPDATA% on
// Windows, $XDG_CONFIG_HOME or ~/.config on Linux.
export function appDataDir() {
  const h = home();
  if (process.platform === "darwin") return path.join(h, "Library", "Application Support");
  if (process.platform === "win32") {
    return process.env.AITOKENMAXXING_HOME ? path.join(h, "AppData", "Roaming") : process.env.APPDATA || path.join(h, "AppData", "Roaming");
  }
  return process.env.AITOKENMAXXING_HOME ? path.join(h, ".config") : process.env.XDG_CONFIG_HOME || path.join(h, ".config");
}

// $XDG_DATA_HOME or ~/.local/share (used by several CLIs on every platform).
export function dataHome() {
  const h = home();
  return process.env.AITOKENMAXXING_HOME ? path.join(h, ".local", "share") : process.env.XDG_DATA_HOME || path.join(h, ".local", "share");
}

export function exists(p) {
  try {
    fs.accessSync(p);
    return true;
  } catch {
    return false;
  }
}

// A positive finite number, or 0.
export function num(v) {
  const n = typeof v === "string" && /^\d+(\.\d+)?$/.test(v) ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) && n > 0 ? n : 0;
}

// Milliseconds since 1970 from an ISO string, seconds, or milliseconds; null if unusable.
export function toMs(v) {
  if (typeof v === "number" && Number.isFinite(v) && v > 0) return v < 1e11 ? v * 1000 : v < 1e14 ? v : Math.floor(v / 1000);
  if (typeof v === "string" && v) {
    if (/^\d+(\.\d+)?$/.test(v)) return toMs(Number(v));
    const t = Date.parse(v);
    return Number.isFinite(t) ? t : null;
  }
  return null;
}

// The last folder name of a working directory; project names stay on this computer.
export function projectName(cwd) {
  return typeof cwd === "string" && cwd ? path.basename(cwd.replace(/[\\/]+$/, "")) : "";
}

// Every file under dir whose name passes test, depth-first. Missing folders are skipped.
export function walkFiles(dir, test, outList = [], depth = 0) {
  if (depth > 12) return outList;
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return outList;
  }
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walkFiles(p, test, outList, depth + 1);
    else if (e.isFile() && test(e.name, p)) outList.push(p);
  }
  return outList;
}

export function walkJsonl(dir) {
  return walkFiles(dir, (name) => name.endsWith(".jsonl"));
}

// Parsed JSON, or null for a missing, unreadable or half-written file.
export function readJsonFile(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

// Logs are large (tool output is stored inline), so only lines containing one of the needles are
// decoded and parsed. Lines arrive in file order. Pass no needles to get every line.
export async function scanLines(file, needles, onLine) {
  const keys = needles.map((n) => Buffer.from(n));
  const fh = await fs.promises.open(file, "r");
  try {
    const { rest } = await scanFinishedLines(fh, 0, keys, onLine);
    eachMatchingLine(rest, keys, onLine);
  } finally {
    await fh.close();
  }
}

// Scans the lines from `offset` that end in a newline. Returns where the last of them ends and the
// bytes after it: a last line without a newline, which the tool may still be writing.
export async function scanFinishedLines(fh, offset, keys, onLine, { buffer = Buffer.allocUnsafe(1 << 20), onBytes = () => {} } = {}) {
  let held = 0; // bytes of an unfinished line at the start of the buffer
  for (;;) {
    if (held === buffer.length) buffer = Buffer.concat([buffer], held * 2);
    const { bytesRead } = await fh.read(buffer, held, buffer.length - held, offset + held);
    if (!bytesRead) return { offset, rest: buffer.subarray(0, held) };
    onBytes(bytesRead);
    const end = held + bytesRead;
    const last = buffer.subarray(held, end).lastIndexOf(10);
    if (last < 0) {
      held = end;
      continue;
    }
    const next = held + last + 1;
    eachMatchingLine(buffer.subarray(0, next - 1), keys, onLine);
    buffer.copyWithin(0, next, end);
    held = end - next;
    offset += next;
  }
}

export function eachMatchingLine(body, keys, onLine) {
  if (!keys.length) {
    let pos = 0;
    while (pos < body.length) {
      let end = body.indexOf(10, pos);
      if (end < 0) end = body.length;
      try {
        if (end > pos) onLine(body.toString("utf8", pos, end));
      } catch {}
      pos = end + 1;
    }
    return;
  }
  // Next match of each needle, searched again only once the scan has passed it.
  const next = keys.map((k) => body.indexOf(k));
  let pos = 0;
  while (pos < body.length) {
    let hit = -1;
    for (let j = 0; j < keys.length; j++) {
      if (next[j] >= 0 && next[j] < pos) next[j] = body.indexOf(keys[j], pos);
      if (next[j] >= 0 && (hit < 0 || next[j] < hit)) hit = next[j];
    }
    if (hit < 0) return;
    const start = body.lastIndexOf(10, hit) + 1;
    let end = body.indexOf(10, hit);
    if (end < 0) end = body.length;
    try {
      onLine(body.toString("utf8", start, end));
    } catch {
      // One odd line never stops the scan.
    }
    pos = end + 1;
  }
}

// Read-only SQLite queries, for tools that keep usage in a database. Uses node:sqlite (Node 22.5+)
// when present, otherwise the sqlite3 command; returns null when neither is available so the
// caller can skip that tool. Rows come back as plain objects.
let sqliteModule;
async function nodeSqlite() {
  if (sqliteModule !== undefined) return sqliteModule;
  const emit = process.emitWarning;
  // node:sqlite prints an "experimental" warning on import; this command's output is for people.
  process.emitWarning = (w, ...rest) => (String(w?.message ?? w).includes("SQLite") ? undefined : emit.call(process, w, ...rest));
  try {
    sqliteModule = await import("node:sqlite");
  } catch {
    sqliteModule = null;
  } finally {
    process.emitWarning = emit;
  }
  return sqliteModule;
}

export async function sqliteQuery(dbFile, sql, params = []) {
  if (!exists(dbFile)) return [];
  const mod = await nodeSqlite();
  if (mod?.DatabaseSync) {
    let db;
    try {
      db = new mod.DatabaseSync(dbFile, { readOnly: true });
      return db.prepare(sql).all(...params);
    } catch {
      return [];
    } finally {
      try {
        db?.close();
      } catch {}
    }
  }
  if (params.length) return null; // the sqlite3 fallback only runs fixed queries
  return new Promise((resolve) => {
    execFile("sqlite3", ["-readonly", "-json", dbFile, sql], { maxBuffer: 512 << 20, timeout: 120_000 }, (error, stdout) => {
      if (error) return resolve(error.code === "ENOENT" ? null : []);
      try {
        resolve(stdout.trim() ? JSON.parse(stdout) : []);
      } catch {
        resolve([]);
      }
    });
  });
}
