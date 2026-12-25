import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import claude from "../lib/sources/claude.mjs";
import codex from "../lib/sources/codex.mjs";
import { fixture } from "./source-fixture.mjs";

const cliFile = fileURLToPath(new URL("../bin/aitokenmaxxing.mjs", import.meta.url));
for (const name of ["CLAUDE_CONFIG_DIR", "CODEX_HOME"]) delete process.env[name];

const at = (n) => new Date(Date.UTC(2026, 11, 1) + n * 60_000).toISOString();
const call = (n, extra = {}) => ({
  type: "assistant", timestamp: at(n), requestId: `req_${n}`, sessionId: "s1", cwd: "/work/burnt",
  message: { id: `msg_${n}`, model: "claude-opus-5-6", content: "a secret prompt", usage: { input_tokens: n, output_tokens: 1 } },
  ...extra,
});
const turn = (model, cwd = "/work/burnt") => ({ timestamp: at(0), type: "turn_context", payload: { model, cwd } });
const count = (n, total, used = 10) => ({
  timestamp: at(n), type: "event_msg",
  payload: {
    type: "token_count", rate_limits: { primary: { used_percent: used } },
    info: { total_token_usage: { total_tokens: total }, last_token_usage: { input_tokens: 100 + total, cached_input_tokens: 50, output_tokens: 7, total_tokens: 107 + total } },
  },
});
const lines = (...rows) => rows.map((r) => JSON.stringify(r) + "\n").join("");

// What a run makes of the logs, and how many bytes of them it had to read.
async function run(source, cacheDir) {
  const events = [];
  let limits = null;
  let bytes = 0;
  const files = await source.read((e) => events.push(e), {
    cacheDir,
    onLimits: (tool, ts, rl) => { if (!limits || ts > limits.ts) limits = { ts, rl }; },
    onProgress: (tool, done) => { bytes = done; },
  });
  return { result: { files, events, limits }, bytes };
}

// A run with the cache must give exactly what a run without one gives. Returns that and the bytes read.
async function check(source, cacheDir) {
  const { result } = await run(source);
  const cached = await run(source, cacheDir);
  assert.deepEqual(cached.result, result);
  const again = await run(source, cacheDir);
  assert.deepEqual(again.result, result);
  return { ...result, bytes: cached.bytes, bytesAgain: again.bytes };
}

const inputs = ({ events }) => events.map((e) => e.input);
const cacheFiles = (dir) => fs.readdirSync(dir).filter((name) => name.startsWith("logs-"));

test("a second run gives the same result without reading the logs", async (t) => {
  const { root, file } = fixture(t);
  const cache = path.join(root, "cache");
  file(".claude/projects/p1/a.jsonl", lines({ type: "user", message: { content: "a secret prompt" } }, call(1), call(1), call(2, { isSidechain: true })));
  file(".claude/projects/p1/b.jsonl", lines(call(1), call(3)));
  file(".codex/sessions/a.jsonl", lines(turn("gpt-6.3-astra"), count(1, 100), count(2, 100), count(3, 200, 60)));
  for (const [source, expected] of [[claude, 3], [codex, 2]]) {
    const { events, files, bytes, bytesAgain } = await check(source, cache);
    assert.equal(events.length, expected);
    assert.equal(files, source === claude ? 2 : 1);
    assert.ok(bytes > 0);
    assert.equal(bytesAgain, 0);
  }
  for (const name of cacheFiles(cache)) {
    const saved = path.join(cache, name);
    assert.ok(!fs.readFileSync(saved, "utf8").includes("secret"));
    if (process.platform !== "win32") assert.equal(fs.statSync(saved).mode & 0o777, 0o600);
  }
});

test("a log that grew is read from where the last run stopped", async (t) => {
  const { root, file } = fixture(t);
  const cache = path.join(root, "cache");
  const log = file(".codex/sessions/a.jsonl", lines(turn("gpt-6.3-astra", "/work/one"), count(1, 100)));
  await check(codex, cache);
  // The model, the project and the running total carry over: the first line repeats the last count.
  const more = lines(count(2, 100), count(3, 200, 70));
  fs.appendFileSync(log, more);
  const { events, limits, bytes } = await check(codex, cache);
  assert.deepEqual(events.map((e) => [e.model, e.project]), [["gpt-6.3-astra", "one"], ["gpt-6.3-astra", "one"]]);
  assert.equal(limits.rl.primary.used_percent, 70);
  assert.equal(bytes, Buffer.byteLength(more));
});

test("a last line without a newline counts once, finished or not", async (t) => {
  const { root, file } = fixture(t);
  const cache = path.join(root, "cache");
  const second = lines(call(2));
  const log = file(".claude/projects/p/a.jsonl", lines(call(1)) + second.slice(0, 40));
  assert.deepEqual(inputs(await check(claude, cache)), [1]);
  fs.appendFileSync(log, second.slice(40, -1));
  assert.deepEqual(inputs(await check(claude, cache)), [1, 2]);
  fs.appendFileSync(log, "\n" + lines(call(3)));
  assert.deepEqual(inputs(await check(claude, cache)), [1, 2, 3]);
});

test("a truncated or rewritten log is read again", async (t) => {
  const { root, file } = fixture(t);
  const cache = path.join(root, "cache");
  const log = file(".claude/projects/p/a.jsonl", lines(call(1), call(2), call(3)));
  assert.deepEqual(inputs(await check(claude, cache)), [1, 2, 3]);
  fs.writeFileSync(log, lines(call(1)));
  assert.deepEqual(inputs(await check(claude, cache)), [1]);
  fs.writeFileSync(log, lines(call(4), call(5), call(6), call(7)));
  assert.deepEqual(inputs(await check(claude, cache)), [4, 5, 6, 7]);
  // The same size: only the time tells.
  fs.writeFileSync(log, lines(call(8), call(5), call(6), call(7)));
  fs.utimesSync(log, new Date(), new Date(Date.now() + 5000));
  assert.deepEqual(inputs(await check(claude, cache)), [8, 5, 6, 7]);
  // A line taken out of the middle, then more added than was removed.
  fs.writeFileSync(log, lines(call(8), call(6), call(7), call(9), call(10)));
  assert.deepEqual(inputs(await check(claude, cache)), [8, 6, 7, 9, 10]);
});

test("a log that changes while it is read is kept only once it holds still", async (t) => {
  const { root, file } = fixture(t);
  const many = (from, n) => lines(...Array.from({ length: n }, (_, i) => call(from + i)));
  const changes = {
    grows: (log) => fs.appendFileSync(log, many(100, 40)),
    "is cut short": (log) => fs.truncateSync(log, 0),
    "is rewritten": (log) => fs.writeFileSync(log, many(200, 20)),
    "grows, then is cut short": (log) => { fs.appendFileSync(log, many(100, 40)); fs.truncateSync(log, 0); },
  };
  for (const [name, change] of Object.entries(changes)) {
    for (const known of [false, true]) {
      const cache = path.join(root, `cache ${name} ${known}`);
      const log = file(".claude/projects/p/a.jsonl", many(1, 10));
      if (known) {
        await check(claude, cache);
        fs.appendFileSync(log, many(11, 10));
      }
      let changed = false;
      await claude.read(() => {}, {
        cacheDir: cache,
        onProgress() {
          if (changed) return;
          changed = true; // after the first bytes were read, before the end was reached
          change(log);
        },
      });
      assert.ok(changed, name);
      // Whatever it becomes next, larger or smaller than any size seen so far, is what counts.
      for (const next of [many(300, 12), many(400, 90)]) {
        fs.writeFileSync(log, next);
        await check(claude, cache);
        assert.equal((await run(claude, cache)).bytes, 0, name);
      }
    }
  }
});

test("a log that grew after it was listed and was cut short while read is not taken for its next contents", async (t) => {
  const { root, file } = fixture(t);
  const cache = path.join(root, "cache");
  const many = (from, n) => lines(...Array.from({ length: n }, (_, i) => call(from + i)));
  const log = file(".claude/projects/p/a.jsonl", many(1, 10));
  const { open } = fs.promises;
  t.after(() => { fs.promises.open = open; });
  fs.promises.open = async (...args) => {
    fs.promises.open = open;
    fs.appendFileSync(log, many(11, 60));
    const fh = await open(...args);
    const read = fh.read.bind(fh);
    fh.read = async (...how) => {
      const result = await read(...how);
      fs.truncateSync(log, 0);
      return result;
    };
    return fh;
  };
  const { result } = await run(claude, cache);
  assert.equal(result.events.length, 70);
  fs.writeFileSync(log, many(300, 12)); // larger than when it was listed, smaller than what was read
  assert.deepEqual(inputs(await check(claude, cache)), Array.from({ length: 12 }, (_, i) => 300 + i));
});

test("a deleted log stops counting, and a copy of its calls elsewhere starts to", async (t) => {
  const { root, file } = fixture(t);
  const cache = path.join(root, "cache");
  const one = file(".claude/projects/a/one.jsonl", lines(call(1), call(2)));
  const two = file(".claude/projects/b/two.jsonl", lines(call(1, { cwd: "/work/copy" }), call(3)));
  assert.equal((await check(claude, cache)).events.length, 3);
  fs.rmSync(one);
  const after = await check(claude, cache);
  assert.deepEqual(after.events.map((e) => [e.input, e.project]), [[1, "copy"], [3, "burnt"]]);
  assert.ok(!cacheFiles(cache).some((name) => fs.readFileSync(path.join(cache, name), "utf8").includes("one.jsonl")));
  fs.rmSync(two);
  assert.deepEqual(await check(claude, cache), { files: 0, events: [], limits: null, bytes: 0, bytesAgain: 0 });
});

test("a Codex fork that replays its parent adds only its own calls, cold and warm", async (t) => {
  const { root, file } = fixture(t);
  const cache = path.join(root, "cache");
  const parent = file(".codex/sessions/2026/12/01/a.jsonl", lines(turn("gpt-6.3-astra"), count(1, 100), count(2, 200)));
  assert.equal((await check(codex, cache)).events.length, 2);
  // The fork carries new timestamps, and the parent is already in the cache.
  const fork = file(".codex/sessions/2026/12/02/b.jsonl", lines(turn("gpt-6.3-astra"), count(1500, 100), count(1501, 200), count(1502, 300)));
  assert.equal((await check(codex, cache)).events.length, 3);
  assert.equal((await check(codex, path.join(root, "cold"))).events.length, 3);
  fs.appendFileSync(fork, lines(count(1503, 400)));
  assert.equal((await check(codex, cache)).events.length, 4);
  fs.rmSync(parent);
  assert.equal((await check(codex, cache)).events.length, 4);
});

test("a damaged, outdated or foreign cache is ignored", async (t) => {
  const { root, file } = fixture(t);
  const cache = path.join(root, "cache");
  file(".claude/projects/p/a.jsonl", lines(call(11), call(12)));
  file(".codex/sessions/a.jsonl", lines(count(1, 100)));
  await check(codex, cache);
  const foreign = fs.readFileSync(path.join(cache, cacheFiles(cache)[0]));
  await check(claude, cache);
  const saved = path.join(cache, cacheFiles(cache).find((name) => name.startsWith("logs-claude-")));
  const good = fs.readFileSync(saved, "utf8");
  const bad = [
    "", "\n", "{}", "[]", "null", "not a cache", foreign,
    good.slice(0, good.length / 2),
    good.slice(0, good.lastIndexOf("\n") + 1),
    good.replace(",11,", ",99,"),
    "old format\n" + good,
  ];
  for (const contents of bad) {
    fs.writeFileSync(saved, contents);
    const { bytes, bytesAgain } = await check(claude, cache);
    assert.ok(bytes > 0, "read again");
    assert.equal(bytesAgain, 0, "and repaired");
  }
  assert.equal(fs.readFileSync(saved, "utf8"), good);
  fs.rmSync(saved);
  fs.mkdirSync(path.join(saved, "in the way"), { recursive: true });
  await check(claude, cache);
});

test("a cache folder that can't be written only costs time", async (t) => {
  const { root, file } = fixture(t);
  file(".claude/projects/p/a.jsonl", lines(call(1), call(2)));
  const inTheWay = file("cache", "a file, not a folder");
  assert.equal((await check(claude, inTheWay)).events.length, 2);
  assert.equal((await check(claude, path.join(inTheWay, "below"))).events.length, 2);
  if (process.platform === "win32" || process.getuid() === 0) return;
  const readOnly = path.join(root, "read-only");
  fs.mkdirSync(readOnly, { mode: 0o500 });
  assert.equal((await check(claude, readOnly)).events.length, 2);
  assert.deepEqual(fs.readdirSync(readOnly), []);
});

test("a file left by a killed run is cleared later, never one still being written", async (t) => {
  const { root, file } = fixture(t);
  const cache = path.join(root, "cache");
  const log = file(".claude/projects/p/a.jsonl", lines(call(1)));
  await check(claude, cache);
  const [name] = cacheFiles(cache);
  const old = file(`cache/${name}.old.tmp`, "half");
  fs.utimesSync(old, new Date(), new Date(Date.now() - 7_200_000));
  file(`cache/${name}.new.tmp`, "half");
  fs.appendFileSync(log, lines(call(2)));
  await check(claude, cache);
  assert.deepEqual(cacheFiles(cache).sort(), [name, `${name}.new.tmp`]);
});

test("one home's cache never reaches another", async (t) => {
  const first = fixture(t);
  const cache = path.join(first.root, "cache");
  first.file(".claude/projects/p/a.jsonl", lines(call(1), call(2)));
  await check(claude, cache);
  const second = fixture(t);
  second.file(".claude/projects/p/a.jsonl", lines(call(3)));
  assert.deepEqual(inputs(await check(claude, cache)), [3]);
  process.env.AITOKENMAXXING_HOME = first.root;
  const back = await run(claude, cache);
  assert.deepEqual(inputs(back.result), [1, 2]);
  assert.equal(back.bytes, 0);
});

test("the cache keeps up with any mix of changes", async (t) => {
  const { root, file } = fixture(t);
  const cache = path.join(root, "cache");
  let seed = 7;
  const random = (n) => (seed = (seed * 48271) % 2147483647) % n;
  const row = { claude: () => call(random(60), random(9) ? {} : { requestId: undefined, uuid: `u${random(20)}` }), codex: () => (random(6) ? count(random(5000), random(40)) : turn(`gpt-${random(3)}`)) };
  const folder = { claude: ".claude/projects/p", codex: ".codex/sessions" };
  for (let step = 0; step < 60; step++) {
    for (const source of [claude, codex]) {
      const log = path.join(root, folder[source.id], `${random(5)}.jsonl`);
      const text = lines(...Array.from({ length: 1 + random(6) }, row[source.id]));
      const change = random(10);
      if (change === 0) fs.rmSync(log, { force: true });
      else if (change === 1) file(path.relative(root, log), text);
      else if (change === 2 && fs.existsSync(log)) fs.truncateSync(log, random(fs.statSync(log).size + 1));
      else {
        file(path.relative(root, log), (fs.existsSync(log) ? fs.readFileSync(log, "utf8") : "") + (change === 3 ? text.slice(0, -random(80)) : text));
      }
      await check(source, cache);
    }
  }
});

test("runs at the same time agree and leave one whole cache", async (t) => {
  const { root, file } = fixture(t);
  for (let i = 0; i < 40; i++) {
    file(`.claude/projects/p${i % 4}/${i}.jsonl`, lines(...Array.from({ length: 30 }, (_, n) => call(i * 20 + n))));
    file(`.codex/sessions/${i}.jsonl`, lines(turn("gpt-6.3-astra"), ...Array.from({ length: 30 }, (_, n) => count(i * 20 + n, (i * 20 + n + 1) * 10))));
  }
  const cache = path.join(root, "xdg-cache", "aitokenmaxxing");
  file("xdg-cache/aitokenmaxxing/prices-v2.json", "{}"); // recent, so nothing is downloaded
  const env = {
    ...process.env, HOME: root, USERPROFILE: root, AITOKENMAXXING_HOME: root, AITOKENMAXXING_URL: "https://aitokenmaxxing.invalid",
    XDG_CONFIG_HOME: path.join(root, "xdg-config"), XDG_CACHE_HOME: path.join(root, "xdg-cache"),
  };
  const cli = () => new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [cliFile, "--json"], { env, stdio: ["ignore", "pipe", "inherit"] });
    let out = "";
    child.stdout.on("data", (chunk) => (out += chunk));
    child.on("error", reject);
    child.on("close", (code) => (code ? reject(new Error(`exit ${code}`)) : resolve(out)));
  });
  const together = await Promise.all([cli(), cli(), cli()]);
  assert.equal(JSON.parse(together[0]).allTime.calls, 810 + 810);
  const names = fs.readdirSync(cache).sort();
  assert.equal(names.length, 3, names.join(" "));
  for (const out of [...together, await cli()]) assert.equal(out, together[0]);
  for (const source of [claude, codex]) assert.equal((await run(source, cache)).bytes, 0);
});
