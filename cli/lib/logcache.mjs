// Claude Code and Codex keep every tool output in their logs, often many gigabytes, and reading it
// all takes minutes on a busy disk. So what each log came to is kept in the cache folder, and the
// next run reads only what was added since.
//
// A reader that uses this has:
//   code     its own import.meta.url
//   needles  only lines containing one of these are parsed
//   start    a log's state before its first line (plain JSON values)
//   parse(line, state, file)  returns [key, event] for a line that records a call, with a null
//            event when the call counts for nothing. It may change `state`, and must depend on
//            nothing else.
// A key marks one call. The same call can be in several logs, so each log keeps its keys, and
// countLogs drops repeats across all of them on every run.

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { eachMatchingLine, scanFinishedLines, walkJsonl } from "./util.mjs";

const AT_ONCE = 4; // Node runs four file operations at a time
const BUFFER = 1 << 20;
const SAVE_EVERY_MS = 10_000;
const CHECKED_BYTES = 4096;

// Every log under the reader's folders, in folder order. A log that can't be read comes back as
// its error. ctx.cacheDir turns the cache on; ctx.onProgress(tool, done, total) reports bytes.
export async function readLogs(reader, { cacheDir, onProgress = () => {} } = {}) {
  const roots = reader.where();
  const files = roots.flatMap((dir) => walkJsonl(dir));
  const cache = openCache(reader, roots, cacheDir);
  const known = cache.load();
  const entries = new Map(); // what this run saves: deleted logs drop out
  const results = new Array(files.length);
  const unread = [];
  let total = 0;
  await eachAtOnce(files, async (file, i) => {
    try {
      const { size, mtimeMs } = await fs.promises.stat(file);
      const entry = known.get(file);
      if (entry) entries.set(file, entry);
      const same = entry?.size === size && entry.mtimeMs === mtimeMs;
      if (same && entry.offset === size) {
        results[i] = entry.log;
        return;
      }
      // Tools only ever add to a log, so one that grew continues where the last run stopped.
      const from = entry && (same || size > entry.size) ? entry : null;
      unread.push({ i, file, from });
      total += size - (from ? from.offset : 0);
    } catch (error) {
      results[i] = error;
    }
  });

  const keys = reader.needles.map((n) => Buffer.from(n));
  const buffers = Array.from({ length: AT_ONCE }, () => Buffer.allocUnsafe(BUFFER));
  let done = 0;
  let changed = entries.size !== known.size;
  let saveAt = performance.now() + SAVE_EVERY_MS;
  const onBytes = (n) => onProgress(reader.tool, Math.min((done += n), total), total);
  await eachAtOnce(unread.sort((a, b) => a.i - b.i), async (job, _, worker) => {
    try {
      const { entry, log, resumed } = await readLog(reader, job, keys, { buffer: buffers[worker], onBytes });
      results[job.i] = log;
      if (entry) entries.set(job.file, entry);
      // The last run's entry still holds for a log that only grew.
      if (entry || (!resumed && entries.delete(job.file))) changed = true;
    } catch (error) {
      if (entries.delete(job.file)) changed = true;
      results[job.i] = error;
    }
    // A first run that gets stopped halfway leaves the next one less to do.
    if (performance.now() > saveAt) {
      const started = performance.now();
      cache.save(entries);
      saveAt = performance.now() + Math.max(SAVE_EVERY_MS, 20 * (performance.now() - started));
    }
  });
  if (changed) cache.save(entries);
  // A log deleted since it was listed is not there to count.
  return results.filter((r) => r?.code !== "ENOENT");
}

// Emits every call once, in the order of the logs and of their lines. Returns how many logs.
export function countLogs(reader, logs, onEvent) {
  const seen = new Set();
  for (const log of logs) {
    if (log instanceof Error) throw log;
    for (const row of log.rows) {
      if (row[0] !== null) {
        if (seen.has(row[0])) continue;
        seen.add(row[0]);
      }
      if (row.length > 1) onEvent(unpack(reader.tool, row, log.names));
    }
  }
  return logs.length;
}

// The entry is null for a log that changed while it was read. What it came to then counts, but the
// next run could not tell which bytes that was, so it is kept once a run sees the log hold still.
async function readLog(reader, { file, from }, keys, options) {
  const fh = await fs.promises.open(file, "r");
  try {
    const { size, mtimeMs } = await fh.stat();
    const resume = Boolean(from) && (await checksumBefore(fh, from.offset)) === from.checksum;
    const log = resume ? copy(from.log) : { state: { ...reader.start }, names: [], rows: [] };
    const { offset, rest } = await scanFinishedLines(fh, resume ? from.offset : 0, keys, adder(reader, log, file), options);
    const checksum = await checksumBefore(fh, offset);
    const after = await fh.stat();
    let entry = null;
    if (after.size === size && after.mtimeMs === mtimeMs && checksum !== null) {
      const line = JSON.stringify([file, size, mtimeMs, offset, checksum, log.state, log.names, log.rows]) + "\n";
      entry = { size, mtimeMs, offset, checksum, log, line };
    }
    if (!rest.length) return { entry, log, resumed: resume };
    // A last line without a newline counts now, but it may be half written: read it again next time.
    const whole = copy(log);
    eachMatchingLine(rest, keys, adder(reader, whole, file));
    return { entry, log: whole, resumed: resume };
  } finally {
    await fh.close();
  }
}

// Rows are never changed once added, so a copy can share them.
function copy({ state, names, rows }) {
  return { state: { ...state }, names: [...names], rows: [...rows] };
}

function adder(reader, log, file) {
  const seen = new Set(log.rows.map(([key]) => key));
  return (line) => {
    const found = reader.parse(line, log.state, file);
    if (!found) return;
    const [key, event] = found;
    if (key !== null) {
      if (seen.has(key)) return;
      seen.add(key);
    }
    if (event) log.rows.push(pack(key, event, log.names));
    else if (key !== null) log.rows.push([key]);
  };
}

// A call as a log keeps it. The same few names are in every row, so rows hold their number.
function pack(key, e, names) {
  const number = (name) => {
    const i = names.lastIndexOf(name);
    return i < 0 ? names.push(name) - 1 : i;
  };
  return [
    key, e.ts, number(e.model), e.input, e.output, e.cacheRead, e.cacheWrite, e.cacheWrite1h, e.reasoning,
    e.fast, number(e.session), number(e.project), e.sidechain,
  ];
}

function unpack(tool, row, names) {
  const [, ts, model, input, output, cacheRead, cacheWrite, cacheWrite1h, reasoning, fast, session, project, sidechain] = row;
  return {
    tool, ts, model: names[model], input, output, cacheRead, cacheWrite, cacheWrite1h, reasoning,
    fast, session: names[session], project: names[project], sidechain,
  };
}

// Tells a log that grew from one that was rewritten: the bytes before `offset` are still the same.
// Null for a log that doesn't reach that far.
async function checksumBefore(fh, offset) {
  const length = Math.min(offset, CHECKED_BYTES);
  const { buffer, bytesRead } = await fh.read(Buffer.alloc(length), 0, length, offset - length);
  return bytesRead === length ? sha256(buffer) : null;
}

function sha256(...parts) {
  const hash = crypto.createHash("sha256");
  for (const part of parts) hash.update(part);
  return hash.digest("base64url");
}

async function eachAtOnce(items, work) {
  let next = 0;
  const worker = async (_, w) => {
    while (next < items.length) {
      const i = next++;
      await work(items[i], i, w);
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
}

// One file per reader and set of folders: a line of JSON per log, then a checksum. The checksum also
// covers the folders and the code that made the entries, so a damaged file, another home's file and
// one from a version that read logs differently are all simply not used. The cache never matters to
// the result: without one, every log is read.
function openCache(reader, roots, dir) {
  const none = { load: () => new Map(), save() {} };
  if (!dir || !roots.length) return none;
  let made;
  try {
    made = sha256(JSON.stringify(roots), ...[reader.code, import.meta.url, new URL("./util.mjs", import.meta.url)].map((url) => fs.readFileSync(fileURLToPath(url))));
  } catch {
    return none;
  }
  const base = `logs-${reader.id}-${sha256(JSON.stringify(roots)).slice(0, 12)}.json`;
  const file = path.join(dir, base);
  return {
    load() {
      const entries = new Map();
      try {
        const data = fs.readFileSync(file);
        const end = data.lastIndexOf(10) + 1;
        const lines = data.subarray(0, end);
        if (data.toString("latin1", end) !== sha256(made, lines)) return entries;
        eachMatchingLine(lines, [], (line) => {
          const [name, size, mtimeMs, offset, checksum, state, names, rows] = JSON.parse(line);
          entries.set(name, { size, mtimeMs, offset, checksum, log: { state, names, rows }, line: line + "\n" });
        });
      } catch {}
      return entries;
    },
    save(entries) {
      // Written aside and renamed, so runs at the same time each leave a whole file.
      const temp = `${file}.${crypto.randomUUID()}.tmp`;
      try {
        fs.mkdirSync(dir, { recursive: true });
        const fd = fs.openSync(temp, "wx", 0o600);
        try {
          const hash = crypto.createHash("sha256").update(made);
          for (const { line } of entries.values()) {
            hash.update(line);
            fs.writeFileSync(fd, line);
          }
          fs.writeFileSync(fd, hash.digest("base64url"));
        } finally {
          fs.closeSync(fd);
        }
        fs.renameSync(temp, file);
        // A run killed while writing leaves its file behind.
        for (const name of fs.readdirSync(dir)) {
          if (!name.startsWith(base) || !name.endsWith(".tmp")) continue;
          const old = path.join(dir, name);
          const written = fs.statSync(old, { throwIfNoEntry: false })?.mtimeMs; // another run may be done with it
          if (Date.now() - written > 3_600_000) fs.rmSync(old, { force: true });
        }
      } catch {
        try {
          fs.rmSync(temp, { force: true });
        } catch {}
      }
    },
  };
}
