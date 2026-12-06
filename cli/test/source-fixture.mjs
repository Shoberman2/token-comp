import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const time = "2026-10-31T14:00:00.000Z";
export const ts = Date.parse(time);

export function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "aitokenmaxxing-"));
  const previous = process.env.AITOKENMAXXING_HOME;
  process.env.AITOKENMAXXING_HOME = root;
  t.after(() => {
    if (previous === undefined) delete process.env.AITOKENMAXXING_HOME;
    else process.env.AITOKENMAXXING_HOME = previous;
    fs.rmSync(root, { recursive: true, force: true });
  });
  function file(relative, contents) {
    const absolute = path.join(root, relative);
    fs.mkdirSync(path.dirname(absolute), { recursive: true });
    fs.writeFileSync(absolute, contents);
    return absolute;
  }
  return {
    root,
    file,
    json: (name, value) => file(name, JSON.stringify(value)),
    jsonl: (name, ...rows) => file(name, ["{bad json", ...rows.map((r) => JSON.stringify(r))].join("\n")),
    async db(name, sql) {
      const absolute = path.join(root, name);
      fs.mkdirSync(path.dirname(absolute), { recursive: true });
      let sqlite;
      try {
        sqlite = await import("node:sqlite");
      } catch {}
      if (sqlite) {
        const db = new sqlite.DatabaseSync(absolute);
        try {
          db.exec(sql);
        } finally {
          db.close();
        }
      } else {
        try {
          execFileSync("sqlite3", [absolute], { input: sql, stdio: ["pipe", "pipe", "pipe"] });
        } catch (error) {
          if (error.code !== "ENOENT") throw error;
          t.skip("SQLite fixture requires node:sqlite or sqlite3");
          return false;
        }
      }
      return true;
    },
  };
}

export async function read(source) {
  const events = [];
  await source.read((event) => events.push(event));
  for (const event of events) {
    assert.equal(event.tool, source.tool);
    assert.ok(event.session.startsWith(`${source.id}:`));
    assert.ok(event.ts > 0 && event.output >= event.reasoning);
  }
  return events;
}

export function counts(events) {
  return events.map(({ input, output, cacheRead, cacheWrite, reasoning }) => [input, output, cacheRead, cacheWrite, reasoning]);
}
