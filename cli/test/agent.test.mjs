import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import test, { after } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

// Point config at a fresh folder before the CLI module reads its paths.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "aitokenmaxxing-agent-"));
process.env.HOME = tmp;
process.env.AITOKENMAXXING_HOME = tmp;
process.env.AITOKENMAXXING_URL = "https://aitokenmaxxing.invalid";
process.env.XDG_CONFIG_HOME = path.join(tmp, "config");
process.env.XDG_CACHE_HOME = path.join(tmp, "cache");
process.env.XDG_DATA_HOME = path.join(tmp, "data");
process.env.CLAUDE_CONFIG_DIR = path.join(tmp, "claude");
process.env.CODEX_HOME = path.join(tmp, "codex");
const loginFile = path.join(tmp, "config", "aitokenmaxxing", "login.json");
const configFile = path.join(path.dirname(loginFile), "config.json");
const pricesFile = path.join(tmp, "cache", "aitokenmaxxing", "prices-v2.json");
const logFile = path.join(tmp, "claude", "projects", "fixture", "session.jsonl");
const cliFile = fileURLToPath(new URL("../bin/aitokenmaxxing.mjs", import.meta.url));
// Exercise the Mac installation path on any host. No call may reach launchctl or a real dialog.
function fakeScheduler(fs, home, answer, fail) {
  const file = home + "/fake-loaded";
  return (command, args) => {
    if (command === "/usr/bin/osascript") return { status: 0, stdout: answer };
    if (command !== "/bin/launchctl") throw new Error("Unexpected subprocess");
    if (args[0] === "bootstrap" && !fail) fs.writeFileSync(file, "1");
    // Another command saving its own choice while this one starts or checks the job.
    const meanwhile = home + "/during-" + args[0] + ".json";
    if (fs.existsSync(meanwhile)) {
      const { to, body } = JSON.parse(fs.readFileSync(meanwhile, "utf8"));
      fs.rmSync(meanwhile);
      fs.writeFileSync(to, JSON.stringify(body));
    }
    if (args[0] === "bootout") fs.rmSync(file, { force: true });
    return { status: args[0] === "print" ? Number(!fs.existsSync(file)) : Number(!!fail && args[0] === "bootstrap") };
  };
}

import childProcess from "node:child_process";
import { syncBuiltinESMExports } from "node:module";
const nativePlatform = process.platform;
Object.defineProperty(process, "platform", { value: "darwin" });
const originalSpawn = childProcess.spawnSync;
childProcess.spawnSync = fakeScheduler(fs, tmp);
syncBuiltinESMExports();
const { MCP_TOOLS, daysBack, finishLogin, mcpHandle, startLogin, scheduledSlot, scheduledDays } = await import("../bin/aitokenmaxxing.mjs");
Object.defineProperty(process, "platform", { value: nativePlatform });
childProcess.spawnSync = originalSpawn;
syncBuiltinESMExports();
after(() => fs.rmSync(tmp, { recursive: true, force: true }));

const config = { site: process.env.AITOKENMAXXING_URL, token: "fixture-token", handle: "tester", connectedAt: "fixture", extra: "keep me" };

function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value));
}

function setupSync(t, savedConfig = config, { cachePrices = false } = {}) {
  const now = Date.now();
  const from = daysBack(now, 4);
  const to = daysBack(now, 2);
  writeJson(configFile, savedConfig);
  fs.mkdirSync(path.dirname(logFile), { recursive: true });
  fs.writeFileSync(logFile, [from, to].map((day) => JSON.stringify({
    type: "assistant",
    timestamp: new Date(`${day}T12:00:00`).toISOString(),
    message: { model: "test-model", usage: { input_tokens: 100, output_tokens: 50 } },
  })).join("\n") + "\n");
  if (cachePrices) writeJson(pricesFile, {});
  t.after(() => {
    for (const file of [configFile, logFile, pricesFile, loginFile]) fs.rmSync(file, { force: true });
  });
  return { from, to };
}

function callTool(name, args = {}) {
  return mcpHandle({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } });
}

async function toolResult(name, args) {
  const { result } = await callTool(name, args);
  assert.equal(result.isError, undefined, result.content[0].text);
  return JSON.parse(result.content[0].text);
}

// Approves the way an agent does: preview, ask, then name that preview.
async function approve(post) {
  const { previewId } = await toolResult("sync_token_usage");
  return callTool("sync_token_usage", { post, previewId });
}

function stubFetch(t, fetch) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
}

function runCli(args, { tty = false, expectUpload = false, input = "", answer = "", fail = false, file = cliFile, exchange } = {}) {
  return spawnSync(process.execPath, [
    "--input-type=module", "-e", `
      import assert from "node:assert/strict";
      import { pathToFileURL } from "node:url";
      import childProcess from "node:child_process";
      import fs from "node:fs";
      import { syncBuiltinESMExports } from "node:module";
      Object.defineProperty(process, "platform", { value: "darwin" });
      childProcess.spawnSync = (${fakeScheduler.toString()})(fs, process.env.HOME, ${JSON.stringify(answer)}, ${fail});
      syncBuiltinESMExports();
      Object.defineProperty(process.stdin, "isTTY", { value: ${tty} });
      Object.defineProperty(process.stdout, "isTTY", { value: ${tty} });
      let calls = 0;
      const exchange = ${JSON.stringify(exchange ?? null)};
      globalThis.fetch = async (url, options) => {
        if (exchange && url === process.env.AITOKENMAXXING_URL + "/api/sync/exchange") {
          const { code, name, ...rest } = JSON.parse(options.body);
          assert.equal(code, exchange.code);
          assert.ok(name, "the computer says its name");
          assert.deepEqual(rest, {});
          if (exchange.meanwhile) fs.writeFileSync(exchange.meanwhile.file, JSON.stringify(exchange.meanwhile.config));
          return { ok: !exchange.error, status: exchange.error ? 401 : 200, json: async () => exchange.error ? { error: exchange.error } : { token: "paired-token", handle: "ana" } };
        }
        calls++;
        assert.equal(url, process.env.AITOKENMAXXING_URL + "/api/sync");
        assert.equal(options.method, "POST");
        return { ok: true, status: 200, json: async () => ({ handle: "tester" }) };
      };
      process.on("exit", () => assert.equal(calls, ${Number(expectUpload)}));
      await import(pathToFileURL(process.argv[1]).href);
    `, "--", file, ...args,
  ], { input, encoding: "utf8", env: { ...process.env, NO_COLOR: "1" }, timeout: 10_000 });
}

test("login --start saves a private verifier and links to the approval page", () => {
  const { url, expiresInMinutes } = startLogin();
  const u = new URL(url);
  assert.equal(u.pathname, "/connect");
  assert.match(u.searchParams.get("challenge"), /^[A-Za-z0-9_-]{43}$/);
  assert.equal(u.searchParams.has("port"), false, "no local callback, so nothing has to wait");
  assert.equal(expiresInMinutes, 60);
  const saved = JSON.parse(fs.readFileSync(loginFile, "utf8"));
  assert.match(saved.verifier, /^[A-Za-z0-9_-]{43}$/);
  if (process.platform !== "win32") assert.equal(fs.statSync(loginFile).mode & 0o777, 0o600);
});

test("login --finish rejects a malformed code without spending the pending login", async () => {
  startLogin();
  await assert.rejects(finishLogin("nope"), /doesn't look right/);
  assert.ok(fs.existsSync(loginFile), "the person can still paste the right code");
});

test("login --finish needs a login started on this computer, and expires", async () => {
  fs.rmSync(loginFile, { force: true });
  await assert.rejects(finishLogin(`btc_${"0".repeat(32)}`), /No connection was started/);
  startLogin();
  const saved = JSON.parse(fs.readFileSync(loginFile, "utf8"));
  fs.writeFileSync(loginFile, JSON.stringify({ ...saved, startedAt: Date.now() - 61 * 60_000 }));
  await assert.rejects(finishLogin(`btc_${"0".repeat(32)}`), /expired/);
  assert.equal(fs.existsSync(loginFile), false);
});

test("mcp: initialize, list tools, ignore notifications", async () => {
  const init = await mcpHandle({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-03-26" } });
  assert.equal(init.result.protocolVersion, "2025-03-26");
  assert.equal(init.result.serverInfo.name, "aitokenmaxxing");
  assert.deepEqual(init.result.capabilities, { tools: {} });
  const unknownVersion = await mcpHandle({ jsonrpc: "2.0", id: 2, method: "initialize", params: { protocolVersion: "1999-01-01" } });
  assert.equal(unknownVersion.result.protocolVersion, "2025-06-18");

  assert.equal(await mcpHandle({ jsonrpc: "2.0", method: "notifications/initialized" }), null);
  const list = await mcpHandle({ jsonrpc: "2.0", id: 3, method: "tools/list" });
  assert.deepEqual(
    list.result.tools.map((t) => t.name),
    ["get_token_usage", "get_leaderboard", "connect_start", "connect_finish", "sync_token_usage", "set_posting_rule"],
  );
  const sync = list.result.tools.find((t) => t.name === "sync_token_usage");
  assert.deepEqual(sync.inputSchema.properties.post.enum, ["once", "daily"]);
  assert.ok(!sync.inputSchema.required?.includes("post"));
  const set = list.result.tools.find((t) => t.name === "set_posting_rule");
  assert.deepEqual(set.inputSchema.properties.rule.enum, ["ask", "daily", "remind"]);
  assert.deepEqual(set.inputSchema.required, ["rule"]);
  for (const t of MCP_TOOLS) assert.equal(t.inputSchema.type, "object");
  assert.equal(MCP_TOOLS.find((t) => t.name === "get_token_usage").annotations.readOnlyHint, true);
});

test("mcp: ask previews local usage without fetching or saving anything", async (t) => {
  const { from, to } = setupSync(t);
  let fetches = 0;
  stubFetch(t, () => {
    fetches++;
    assert.fail("The preview must never fetch");
  });

  const result = await toolResult("sync_token_usage");
  assert.equal(result.needsChoice, true);
  assert.equal(result.postingRule, "ask");
  assert.deepEqual(result.preview, { days: 2, tokens: 300, from, to });
  assert.match(result.question, /300 tokens.*profile.*friends' feeds\?/);
  assert.deepEqual(result.choices.map(({ post }) => post), ["once", "daily", undefined]);
  assert.equal(result.choices[2].label, "Not now");
  assert.match(result.choices[2].description, /tomorrow/);
  assert.deepEqual(JSON.parse(fs.readFileSync(configFile, "utf8")), config);

  const empty = await toolResult("sync_token_usage", { days: 1 });
  assert.equal(empty.postingRule, "ask");
  assert.equal(empty.days, 0);
  assert.match(empty.message, /nothing to sync/);
  assert.equal(empty.needsChoice, undefined);
  assert.equal(empty.question, undefined);
  const invalid = await callTool("sync_token_usage", { post: null });
  assert.equal(invalid.result.isError, true);
  assert.match(invalid.result.content[0].text, /post must be once or daily/);
  assert.equal(fetches, 0);
});

test("mcp: once posts once and daily persists after successful upload", async (t) => {
  const { from, to } = setupSync(t, { ...config, posting: "ask" }, { cachePrices: true });
  const uploads = [];
  stubFetch(t, async (url, options) => {
    assert.equal(url, `${config.site}/api/sync`);
    assert.equal(options.method, "POST");
    assert.equal(options.headers.Authorization, `Bearer ${config.token}`);
    const saved = JSON.parse(fs.readFileSync(configFile, "utf8"));
    assert.equal(saved.posting, uploads.length > 1 ? "daily" : "ask");
    uploads.push(JSON.parse(options.body));
    return { ok: true, status: 200, json: async () => ({ handle: config.handle }) };
  });

  const once = JSON.parse((await approve("once")).result.content[0].text);
  assert.deepEqual(once, { handle: config.handle, profileUrl: null, days: 2, tokens: 300, postingRule: "ask" });
  assert.equal(uploads.length, 1);
  assert.deepEqual(uploads[0].days.map((day) => [day.day, day.tools]), [
    [from, [{ name: "Claude Code", tokens: 150 }]],
    [to, [{ name: "Claude Code", tokens: 150 }]],
  ]);
  assert.equal((await toolResult("sync_token_usage")).needsChoice, true);
  assert.equal(JSON.parse((await approve("daily")).result.content[0].text).postingRule, "daily");
  assert.equal((await toolResult("sync_token_usage")).postingRule, "daily");
  assert.equal(uploads.length, 3);
  assert.deepEqual(uploads[1], uploads[0]);
  assert.deepEqual(uploads[2], uploads[0]);
  assert.deepEqual(await toolResult("sync_token_usage", { days: 1 }), {
    handle: config.handle, profileUrl: null, days: 0, tokens: 0, postingRule: "daily",
  });
  assert.equal(uploads.length, 3);
});

test("mcp: set_posting_rule round-trips and a fresh connection resets it", async (t) => {
  setupSync(t);
  assert.equal((await toolResult("set_posting_rule", { rule: "daily" })).schedule, "daily");
  const connected = await toolResult("connect_start");
  assert.equal(connected.alreadyConnected, true);
  assert.equal(connected.postingRule, "daily");
  assert.deepEqual(await toolResult("set_posting_rule", { rule: "ask" }), { postingRule: "ask" });
  assert.equal((await toolResult("connect_start")).postingRule, "ask");
  const { choiceId, ...saved } = JSON.parse(fs.readFileSync(configFile, "utf8"));
  assert.ok(choiceId);
  assert.deepEqual(saved, { ...config, posting: "ask" });
  if (process.platform !== "win32") assert.equal(fs.statSync(configFile).mode & 0o777, 0o600);
  assert.equal((await callTool("set_posting_rule")).result.isError, true);

  await toolResult("set_posting_rule", { rule: "daily" });
  startLogin();
  stubFetch(t, async (url) => {
    assert.equal(url, `${config.site}/api/sync/exchange`);
    return { ok: true, status: 200, json: async () => ({ token: "new-token", handle: config.handle }) };
  });
  const finished = await toolResult("connect_finish", { code: `btc_${"0".repeat(32)}` });
  assert.equal(finished.connected, true);
  assert.equal(finished.postingRule, "ask");
  assert.equal((await toolResult("connect_start")).postingRule, "ask");
});

test("cli: posting reads and sets the rule, and requires a connection", (t) => {
  setupSync(t);
  assert.equal(runCli(["posting"]).stdout.trim(), "Posting rule: ask.");
  for (const rule of ["daily", "ask"]) {
    const set = runCli(["posting", rule, "--json"]);
    assert.equal(set.status, 0, set.stderr);
    const status = JSON.parse(set.stdout);
    assert.equal(status.postingRule, rule);
    assert.equal(status.schedule, rule === "daily" ? "daily" : undefined);
    assert.deepEqual(JSON.parse(runCli(["posting", "--json"]).stdout), status);
    const saved = JSON.parse(fs.readFileSync(configFile, "utf8"));
    assert.equal(saved.posting, rule);
    assert.equal(saved.extra, config.extra);
  }
  fs.rmSync(configFile);
  const disconnected = runCli(["posting"]);
  assert.equal(disconnected.status, 1);
  assert.match(disconnected.stderr, /isn't connected/);
});

test("cli: JSON and redirected sync preview, a terminal also needs explicit approval", async (t) => {
  setupSync(t, config, { cachePrices: true });
  const preview = runCli(["sync", "--json"]);
  assert.equal(preview.status, 0, preview.stderr);
  const { previewId, ...sameAsMcp } = await toolResult("sync_token_usage");
  assert.ok(previewId);
  assert.deepEqual(JSON.parse(preview.stdout), sameAsMcp);
  const ttyJson = runCli(["sync", "--json"], { tty: true });
  assert.equal(ttyJson.status, 0, ttyJson.stderr);
  assert.deepEqual(JSON.parse(ttyJson.stdout), JSON.parse(preview.stdout));
  const plain = runCli(["sync", "--days", "5"]);
  assert.equal(plain.status, 0, plain.stderr);
  assert.match(plain.stdout, /300 tokens/);
  assert.ok(plain.stdout.includes(`Usage dates: ${JSON.parse(preview.stdout).preview.from}`));
  assert.match(plain.stdout, /sync --days 5 --as tester --post once/);
  assert.match(plain.stdout, /sync --days 5 --as tester --post daily/);

  for (const input of ["", "\n", "3\n", "bogus\n"]) {
    const skip = runCli(["sync"], { tty: true, input });
    assert.equal(skip.status, 0, skip.stderr);
    assert.match(skip.stdout, /Post this time/);
    assert.match(skip.stdout, /Nothing posted/);
  }
  const terminal = runCli(["sync"], { tty: true, input: "1\n", expectUpload: true });
  assert.equal(terminal.status, 0, terminal.stderr);
  assert.match(terminal.stdout, /Synced 2 days/);
  for (const args of [["--post", "once", "sync"], ["sync", "--post", "daily"], ["sync"]]) {
    const synced = runCli([...args, "--json"], { expectUpload: true });
    assert.equal(synced.status, 0, synced.stderr);
    assert.equal(JSON.parse(synced.stdout).postingRule, args.includes("once") ? "ask" : "daily");
  }
  for (const args of [["sync", "--post"], ["--post", "yes", "sync"], ["sync", "--post", "sync"]]) {
    const invalid = runCli(args);
    assert.equal(invalid.status, 1);
    assert.match(invalid.stderr, /--post must be once or daily/);
  }
  fs.rmSync(configFile);
  const disconnected = runCli(["sync", "--json"]);
  assert.equal(disconnected.status, 0, disconnected.stderr);
  assert.deepEqual(JSON.parse(disconnected.stdout), JSON.parse(preview.stdout));
});

test("mcp: errors come back as results or JSON-RPC errors, never thrown", async () => {
  const notConnected = await mcpHandle({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "sync_token_usage", arguments: {} } });
  assert.equal(notConnected.result.isError, true);
  assert.match(notConnected.result.content[0].text, /connect_start/);
  const ruleNotConnected = await callTool("set_posting_rule", { rule: "daily" });
  assert.equal(ruleNotConnected.result.isError, true);
  assert.equal(ruleNotConnected.result.content[0].text, notConnected.result.content[0].text);

  const badDays = await mcpHandle({ jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "sync_token_usage", arguments: { days: 99 } } });
  assert.equal(badDays.result.isError, true);

  const start = await mcpHandle({ jsonrpc: "2.0", id: 6, method: "tools/call", params: { name: "connect_start", arguments: {} } });
  assert.match(JSON.parse(start.result.content[0].text).url, /\/connect\?challenge=/);

  const unknownTool = await mcpHandle({ jsonrpc: "2.0", id: 7, method: "tools/call", params: { name: "rm_rf", arguments: {} } });
  assert.equal(unknownTool.error.code, -32602);
  const unknownMethod = await mcpHandle({ jsonrpc: "2.0", id: 8, method: "resources/list" });
  assert.equal(unknownMethod.error.code, -32601);
});

test("a failed upload or failed schedule installation never opts the user in", async (t) => {
  setupSync(t, config, { cachePrices: true });
  stubFetch(t, async () => ({ status: 500, ok: false, json: async () => ({ error: "oops" }) }));
  const { result } = await approve("daily");
  assert.equal(result.isError, true);
  assert.match(result.content[0].text, /oops/);
  assert.deepEqual(JSON.parse(fs.readFileSync(configFile)), config);
  const failed = runCli(["posting", "daily"], { fail: true });
  assert.equal(failed.status, 1);
  assert.match(failed.stderr, /Could not schedule/);
  assert.equal(JSON.parse(fs.readFileSync(configFile)).posting, "ask");
});

test("scheduled runner survives npx eviction, honors the mode, skips duplicates and stops on ask", (t) => {
  setupSync(t, config, { cachePrices: true });
  const now = new Date();
  fs.appendFileSync(logFile, JSON.stringify({
    type: "assistant", timestamp: now.toISOString(),
    message: { model: "test-model", usage: { input_tokens: 100, output_tokens: 50 } },
  }) + "\n");
  const file = path.join(path.dirname(configFile), "runner", "bin", "aitokenmaxxing.mjs");
  const plist = path.join(tmp, "Library", "LaunchAgents", "co.aitokenmaxxing.daily.plist");
  const status = () => JSON.parse(runCli(["posting", "--json"]).stdout);
  for (const [rule, answer, outcome] of [
    ["remind", "Not now", "skipped"], ["remind", "Post once", "posted"], ["daily", "", "posted"],
  ]) {
    const result = runCli(["posting", rule]);
    assert.equal(result.status, 0, result.stderr);
    assert.match(fs.readFileSync(plist, "utf8"), /scheduled-sync/);
    assert.doesNotMatch(fs.readFileSync(plist, "utf8"), /fixture-token/);
    assert.equal(status().postingRule, rule === "remind" ? "ask" : "daily");
    const run = runCli(["scheduled-sync"], { file, answer, expectUpload: outcome === "posted" });
    assert.equal(run.status, 0, run.stderr);
    assert.equal(status().lastRun.outcome, outcome);
    assert.equal(runCli(["scheduled-sync"], { file, answer }).status, 0);
  }
  assert.equal(runCli(["posting", "ask"]).status, 0);
  assert.equal(fs.existsSync(plist), false);
  assert.equal(runCli(["scheduled-sync"], { file }).status, 0);
});


test("an overnight wake does not suppress tonight's sync, even on a DST boundary", () => {
  for (const month of [2, 10]) {
    const morning = new Date(2026, month, 8, 8).getTime();
    assert.equal(scheduledSlot(morning), daysBack(morning, 1));
    assert.equal(scheduledSlot(new Date(2026, month, 8, 21).getTime()), daysBack(morning, 0));
  }
});

test("changing consent during collection stops an automatic upload", async (t) => {
  setupSync(t, { ...config, posting: "daily" });
  stubFetch(t, async (url) => {
    assert.match(url, /model_prices/);
    writeJson(configFile, { ...config, posting: "ask" });
    return { status: 200, ok: true, json: async () => ({}) };
  });
  const result = await callTool("sync_token_usage");
  assert.equal(result.result.isError, true);
  assert.match(result.result.content[0].text, /posting choice changed/);
  assert.equal(JSON.parse(fs.readFileSync(configFile)).posting, "ask");
});

test("a missed weekend catches up from the last successful day and respects opt-in and API limits", () => {
  const monday = new Date(2026, 2, 9, 9).getTime();
  assert.equal(scheduledDays(monday, "2026-03-06"), 4);
  assert.equal(scheduledDays(monday, "2026-02-10", "2026-03-06"), 4);
  assert.equal(scheduledDays(monday, "2026-03-09", "2026-03-06"), 1);
  assert.equal(scheduledDays(monday, "2025-11-01"), 31);
});

test("prefer the stable Homebrew alias only for the same Node, and report a vanished binary", async (t) => {
  setupSync(t);
  const { nodePath } = await import("../lib/schedule.mjs");
  if (process.platform !== "win32") {
    const exec = path.join(tmp, "Cellar/node@22/version/bin/node");
    writeJson(exec, {});
    fs.mkdirSync(path.join(tmp, "bin"), { recursive: true });
    const alias = path.join(tmp, "bin/node");
    fs.writeFileSync(alias, "");
    assert.equal(nodePath(exec), exec);
    fs.unlinkSync(alias);
    fs.symlinkSync(exec, alias);
    assert.equal(nodePath(exec), alias);
  }
  const enabled = runCli(["posting", "daily"]);
  assert.equal(enabled.status, 0, enabled.stderr);
  const saved = JSON.parse(fs.readFileSync(configFile));
  assert.ok(saved.scheduleNode);
  writeJson(configFile, { ...saved, scheduleNode: path.join(tmp, "missing-node") });
  assert.equal(JSON.parse(runCli(["posting", "--json"]).stdout).schedule, "inactive");
  assert.match(runCli(["posting"]).stdout, /to restore it, run npx aitokenmaxxing@latest posting daily/i);
  assert.equal(runCli(["posting", "ask"]).status, 0);
});

test("MCP post once keeps the previewed days and counts when the log grows", async (t) => {
  const { from, to } = setupSync(t, config, {cachePrices: true});
  const { preview, previewId } = await toolResult("sync_token_usage");
  assert.equal(preview.tokens, 300);
  fs.appendFileSync(logFile, [new Date(), new Date(to + "T13:00:00")].map(d => JSON.stringify({
    type: "assistant", timestamp: d.toISOString(),
    message: { model: "new-model", usage: { input_tokens: 2500, output_tokens: 50 } },
  })).join("\n")+"\n");
  const uploads = [];
  stubFetch(t, async (url, options) => {
    uploads.push(JSON.parse(options.body));
    return { status: 200, ok: true, json: async () => ({handle: config.handle}) };
  });
  const mismatched = await callTool("sync_token_usage", {days: 1, post:"once", previewId});
  assert.equal(mismatched.result.isError, true);
  assert.equal(uploads.length, 0);
  const result = await toolResult("sync_token_usage", {post:"once", previewId});
  assert.equal(result.tokens, 300);
  assert.deepEqual(uploads[0].days.map(d=>d.day), [from, to]);
});

test("turning posting off during the first daily upload keeps it off", async (t) => {
  setupSync(t, { ...config, posting: "ask" }, { cachePrices: true });
  stubFetch(t, async () => {
    await toolResult("set_posting_rule", { rule: "ask" });
    return { ok: true, status: 200, json: async () => ({ handle: "tester" }) };
  });
  const { result } = await approve("daily");
  assert.equal(result.isError, true);
  assert.match(result.content[0].text, /This sync was posted\. Daily setup failed/);
  const saved = JSON.parse(fs.readFileSync(configFile));
  assert.equal(saved.posting, "ask");
  assert.equal(saved.schedule, undefined);
});

test("a logout that can't reach the server still stops scheduled posting", (t) => {
  setupSync(t);
  assert.equal(runCli(["posting", "daily"]).status, 0);
  // The stub rejects anything but an upload, like a server that can't be reached.
  const left = runCli(["logout"], { expectUpload: true });
  assert.equal(left.status, 1);
  assert.match(left.stderr, /still connected\. Automatic posting and reminders are off\./);
  const saved = JSON.parse(fs.readFileSync(configFile));
  assert.equal(saved.token, config.token);
  assert.equal(saved.posting, "ask");
  assert.equal(saved.schedule, undefined);
  assert.equal(fs.existsSync(path.join(tmp, "fake-loaded")), false);
});

test("a failed logout never touches a newer login, and stops a rule saved meanwhile", async (t) => {
  setupSync(t, { ...config, posting: "daily" });
  const cli = pathToFileURL(cliFile).href;
  const during = (body) => spawnSync(process.execPath, ["--input-type=module", "-e", `
    import fs from "node:fs";
    globalThis.fetch = async () => {
      fs.writeFileSync(${JSON.stringify(configFile)}, ${JSON.stringify(JSON.stringify(body))});
      return { ok: false, status: 503, json: async () => ({}) };
    };
    process.argv = [process.argv[0], ${JSON.stringify(cliFile)}, "logout"];
    await import(${JSON.stringify(cli)});
  `], { encoding: "utf8", env: process.env, timeout: 10_000 });
  const newer = { ...config, token: "newer-token", handle: "other", posting: "ask" };
  assert.equal(during(newer).status, 1);
  assert.deepEqual(JSON.parse(fs.readFileSync(configFile)), newer);

  writeJson(configFile, { ...config, posting: "ask" });
  assert.equal(during({ ...config, posting: "daily" }).status, 1);
  assert.equal(JSON.parse(fs.readFileSync(configFile)).posting, "ask");
});

test("a failed logout during the first daily upload keeps daily posting off", async (t) => {
  setupSync(t, { ...config, posting: "ask" }, { cachePrices: true });
  stubFetch(t, async () => {
    // The stub rejects anything but an upload, like a server that can't be reached.
    assert.equal(runCli(["logout"], { expectUpload: true }).status, 1);
    return { ok: true, status: 200, json: async () => ({ handle: "tester" }) };
  });
  const { result } = await approve("daily");
  assert.equal(result.isError, true);
  assert.match(result.content[0].text, /This sync was posted\. Daily setup failed/);
  const saved = JSON.parse(fs.readFileSync(configFile));
  assert.equal(saved.token, config.token);
  assert.equal(saved.posting, "ask");
  assert.equal(saved.schedule, undefined);
  assert.equal(fs.existsSync(path.join(tmp, "fake-loaded")), false);
});

test("a choice saved while the daily job installs wins", (t) => {
  for (const rule of ["daily", "remind"]) {
    setupSync(t);
    const body = { ...config, posting: "ask", choiceId: "newer" };
    writeJson(path.join(tmp, "during-bootstrap.json"), { to: configFile, body });
    const set = runCli(["posting", rule]);
    assert.equal(set.status, 1);
    assert.match(set.stderr, /posting choice changed/);
    assert.deepEqual(JSON.parse(fs.readFileSync(configFile)), body);
    assert.equal(fs.existsSync(path.join(tmp, "fake-loaded")), false);
  }
});

test("turning posting off during the last write of a daily setup wins", async (t) => {
  setupSync(t);
  // Stop the setup right before it saves "daily", and let `posting ask` start there.
  const child = (body) => ["--input-type=module", "-e", `
    import childProcess from "node:child_process";
    import fs from "node:fs";
    import { syncBuiltinESMExports } from "node:module";
    Object.defineProperty(process, "platform", { value: "darwin" });
    const spawn = childProcess.spawn;
    childProcess.spawnSync = (${fakeScheduler.toString()})(fs, process.env.HOME, "", false);
    syncBuiltinESMExports();
    ${body}
    await import(${JSON.stringify(pathToFileURL(cliFile).href)});
  `, "--"];
  const off = [...child(""), cliFile, "posting", "ask"];
  const setup = spawnSync(process.execPath, [...child(`
    const rename = fs.renameSync;
    fs.renameSync = (from, to) => {
      if (JSON.parse(fs.readFileSync(from, "utf8")).posting === "daily") {
        fs.renameSync = rename;
        spawn(process.execPath, ${JSON.stringify(off)}, { stdio: "ignore" })
          .on("exit", (code) => fs.writeFileSync(process.env.HOME + "/off-exit", String(code)));
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000);
      }
      rename(from, to);
    };
  `), cliFile, "posting", "daily"], { encoding: "utf8", env: { ...process.env, NO_COLOR: "1" }, timeout: 15_000 });
  assert.equal(setup.status, 0, setup.stderr);
  assert.equal(fs.readFileSync(path.join(tmp, "off-exit"), "utf8"), "0");
  const saved = JSON.parse(fs.readFileSync(configFile));
  assert.equal(saved.posting, "ask");
  assert.equal(saved.schedule, undefined);
  assert.equal(fs.existsSync(path.join(tmp, "fake-loaded")), false);
  assert.deepEqual(fs.readdirSync(path.dirname(configFile)).filter((name) => name.startsWith("config.json.")), []);
});

test("a command that ended while changing settings doesn't block the next one", (t) => {
  setupSync(t, { ...config, posting: "daily" });
  const ended = spawnSync(process.execPath, ["-e", ""]).pid;
  fs.writeFileSync(configFile + ".lock", `${ended}-left-behind`);
  const off = runCli(["posting", "ask"]);
  assert.equal(off.status, 0, off.stderr);
  assert.equal(JSON.parse(fs.readFileSync(configFile)).posting, "ask");
  assert.deepEqual(fs.readdirSync(path.dirname(configFile)).filter((name) => name.startsWith("config.json.")), []);
});

test("a command that is still changing settings is never pushed aside", (t) => {
  setupSync(t, { ...config, posting: "daily" });
  t.after(() => fs.rmSync(configFile + ".lock", { force: true }));
  fs.writeFileSync(configFile + ".lock", `${process.pid}-working`);
  const off = runCli(["posting", "ask"]);
  assert.equal(off.status, 1);
  assert.match(off.stderr, /Another aitokenmaxxing command is changing these settings/);
  assert.equal(fs.readFileSync(configFile + ".lock", "utf8"), `${process.pid}-working`);
});

test("a finished logout never removes a newer login", (t) => {
  setupSync(t);
  const newer = { ...config, token: "newer-token", handle: "other" };
  const left = spawnSync(process.execPath, ["--input-type=module", "-e", `
    import fs from "node:fs";
    globalThis.fetch = async () => {
      fs.writeFileSync(${JSON.stringify(configFile)}, ${JSON.stringify(JSON.stringify(newer))});
      return { ok: true, status: 200, json: async () => ({}) };
    };
    process.argv = [process.argv[0], ${JSON.stringify(cliFile)}, "logout"];
    await import(${JSON.stringify(pathToFileURL(cliFile).href)});
  `], { encoding: "utf8", env: process.env, timeout: 10_000 });
  assert.equal(left.status, 0, left.stderr);
  assert.deepEqual(JSON.parse(fs.readFileSync(configFile)), newer);
});

test("MCP approval posts the preview the person saw, never another one", async (t) => {
  setupSync(t, config, { cachePrices: true });
  const log = fs.readFileSync(logFile, "utf8");
  const uploads = [];
  stubFetch(t, async (url, options) => {
    uploads.push(JSON.parse(options.body).days.reduce((sum, d) => sum + d.tools.reduce((a, x) => a + x.tokens, 0), 0));
    return { ok: true, status: 200, json: async () => ({ handle: "tester" }) };
  });
  const first = await toolResult("sync_token_usage");
  fs.appendFileSync(logFile, log.replaceAll('"input_tokens":100', '"input_tokens":7'));
  const second = await toolResult("sync_token_usage");
  assert.notEqual(second.preview.tokens, 300);
  fs.writeFileSync(logFile, log);

  await toolResult("sync_token_usage", { post: "once", previewId: second.previewId });
  // An approval without its preview, with a used one or with a made-up one posts nothing.
  for (const previewId of [undefined, second.previewId, "unknown"]) {
    const { result } = await callTool("sync_token_usage", { post: "once", previewId });
    assert.equal(result.isError, true);
    assert.match(result.content[0].text, /previewId/);
  }
  await toolResult("sync_token_usage", { post: "once", previewId: first.previewId });
  assert.deepEqual(uploads, [second.preview.tokens, 300]);
});

test("retrying an MCP approval after posting was turned off posts nothing", async (t) => {
  setupSync(t, { ...config, posting: "ask" }, { cachePrices: true });
  let uploads = 0;
  stubFetch(t, async () => { uploads++; return { ok: false, status: 503, json: async () => ({}) }; });
  const { previewId } = await toolResult("sync_token_usage");
  for (const post of ["daily", "once"]) assert.equal((await callTool("sync_token_usage", { post, previewId })).result.isError, true);
  assert.equal(uploads, 2);
  assert.equal(runCli(["posting", "ask"]).status, 0);
  for (const post of ["daily", "once"]) {
    const { result } = await callTool("sync_token_usage", { post, previewId });
    assert.equal(result.isError, true);
    assert.match(result.content[0].text, /Preview again and ask/);
  }
  assert.equal(uploads, 2);
  const saved = JSON.parse(fs.readFileSync(configFile));
  assert.equal(saved.posting, "ask");
  assert.equal(saved.schedule, undefined);
});

test("a choice changed while the logs are read stops the upload", (t) => {
  setupSync(t, { ...config, posting: "ask", choiceId: "earlier" });
  // No cached prices, so the sync asks for them after it has read the settings.
  const sync = spawnSync(process.execPath, ["--input-type=module", "-e", `
    import fs from "node:fs";
    globalThis.fetch = async (url, options) => {
      if (options?.method === "POST") { console.error("UPLOADED"); return { ok: true, status: 200, json: async () => ({}) }; }
      fs.writeFileSync(${JSON.stringify(configFile)}, ${JSON.stringify(JSON.stringify({ ...config, posting: "ask", choiceId: "newer" }))});
      return { ok: false, status: 503, json: async () => ({}) };
    };
    process.argv = [process.argv[0], ${JSON.stringify(cliFile)}, "sync", "--post", "daily"];
    await import(${JSON.stringify(pathToFileURL(cliFile).href)});
  `], { encoding: "utf8", env: process.env, timeout: 10_000 });
  assert.equal(sync.status, 1);
  assert.match(sync.stderr, /posting choice changed/);
  assert.doesNotMatch(sync.stderr, /UPLOADED/);
});

test("MCP approval can be retried when the upload fails", async (t) => {
  setupSync(t, config, { cachePrices: true });
  let up = false;
  stubFetch(t, async () => up
    ? { ok: true, status: 200, json: async () => ({ handle: "tester" }) }
    : { ok: false, status: 503, json: async () => ({}) });
  const { previewId } = await toolResult("sync_token_usage");
  assert.equal((await callTool("sync_token_usage", { post: "once", previewId })).result.isError, true);
  up = true;
  assert.equal((await toolResult("sync_token_usage", { post: "once", previewId })).tokens, 300);
});

test("a failed logout says so when automatic posting could not be turned off", (t) => {
  setupSync(t, { ...config, posting: "daily" });
  t.after(() => fs.rmSync(configFile + ".lock", { force: true }));
  fs.writeFileSync(configFile + ".lock", `${process.pid}-working`);
  const left = runCli(["logout"], { expectUpload: true });
  assert.equal(left.status, 1);
  assert.match(left.stderr, /Automatic posting is still on/);
  assert.doesNotMatch(left.stderr, /are off/);
  assert.equal(JSON.parse(fs.readFileSync(configFile)).posting, "daily");
});

test("turning posting off reports a newer choice instead of hiding it, and leaves its job alone", (t) => {
  setupSync(t);
  assert.equal(runCli(["posting", "daily"]).status, 0);
  const body = { ...JSON.parse(fs.readFileSync(configFile)), choiceId: "newer", scheduleId: "newer" };
  // The newer daily choice lands while this command waits for launchctl.
  writeJson(path.join(tmp, "during-print.json"), { to: configFile, body });
  const off = runCli(["posting", "ask"]);
  assert.equal(off.status, 0, off.stderr);
  assert.match(off.stdout, /Posting rule: daily/);
  assert.deepEqual(JSON.parse(fs.readFileSync(configFile)), body);
  assert.equal(runCli(["posting", "ask"]).stdout.trim(), "Posting rule: ask.");
  assert.equal(fs.existsSync(path.join(tmp, "fake-loaded")), false);
});

test("cli: the command from the site connects, then Enter posts and leaving does not", (t) => {
  setupSync(t, config, { cachePrices: true });
  const code = "4F7QX-M9P2K";
  const saved = () => JSON.parse(fs.readFileSync(configFile, "utf8"));

  for (const input of ["", "3\n", "no\n"]) {
    fs.rmSync(configFile, { force: true });
    const skip = runCli([code], { tty: true, input, exchange: { code } });
    assert.equal(skip.status, 0, skip.stderr);
    assert.match(skip.stderr, /Connected as @ana/);
    assert.match(skip.stdout, /300 tokens.*public/);
    assert.match(skip.stdout, /Nothing posted/);
    assert.equal(saved().token, "paired-token");
  }

  fs.rmSync(configFile);
  const posted = runCli([code], { tty: true, input: "\n", exchange: { code }, expectUpload: true });
  assert.equal(posted.status, 0, posted.stderr);
  assert.match(posted.stderr, /Press Enter to post/);
  assert.match(posted.stdout, /Synced 2 days/);
  assert.equal(saved().posting, undefined, "posting once turns nothing on");

  const daily = runCli([code.toLowerCase()], { tty: true, input: "2\n", exchange: { code: code.toLowerCase() }, expectUpload: true });
  assert.equal(daily.status, 0, daily.stderr);
  assert.equal(saved().posting, "daily");
});

test("cli: an agent that runs the command from the site is told to ask first", (t) => {
  setupSync(t, config, { cachePrices: true });
  const code = "4F7QX-M9P2K";
  const agent = runCli([code], { exchange: { code } });
  assert.equal(agent.status, 0, agent.stderr);
  assert.match(agent.stdout, /ask your human/);
  assert.match(agent.stdout, /sync --as ana --post once/);

  // The approval is for that account only, should another one be connected by then.
  const approve = ["sync", "--as", "ana", "--post", "once"];
  assert.equal(runCli(approve, { expectUpload: true }).status, 0);
  writeJson(configFile, { ...config, handle: "bob" });
  const other = runCli(approve);
  assert.equal(other.status, 1);
  assert.match(other.stderr, /connected as @bob now, not as @ana/);
  for (const args of [["sync", "--as=ana", "--post", "once"], ["sync", "--post=once"], ["--days=3", "sync"]]) {
    const refused = runCli(args);
    assert.equal(refused.status, 1);
    assert.match(refused.stderr, /a space instead of the =/);
  }
  fs.rmSync(configFile);
  assert.match(runCli(approve).stderr, /not connected now/);
  assert.match(runCli(["sync", "--as"]).stderr, /--as <handle>/);
});

test("cli: a spent code still works on the computer it connected, and nowhere else", (t) => {
  setupSync(t, config, { cachePrices: true });
  const code = "4F7QX-M9P2K";
  const spent = { code, error: "That code has expired or was already used." };
  const read = () => JSON.parse(fs.readFileSync(configFile, "utf8"));

  // Somebody else's connection, even one that posts every day, is never used or changed.
  for (const other of [{ ...config, posting: "daily" }, config, null]) {
    if (other) writeJson(configFile, other);
    else fs.rmSync(configFile);
    for (const args of [[code], [code, "--json"]]) {
      const refused = runCli(args, { tty: true, input: "\n", exchange: spent });
      assert.equal(refused.status, 1);
      assert.match(refused.stderr, /expired or was already used/);
      assert.deepEqual(fs.existsSync(configFile) ? read() : null, other);
    }
  }

  assert.equal(runCli([code], { tty: true, input: "3\n", exchange: { code } }).status, 0);
  const again = runCli([code.toLowerCase()], { tty: true, input: "\n", exchange: { ...spent, code: code.toLowerCase() }, expectUpload: true });
  assert.equal(again.status, 0, again.stderr);
  assert.match(again.stderr, /already connected as @ana/);
  assert.equal(read().token, "paired-token");
  assert.equal(JSON.stringify(read()).includes(code), false, "the code itself is not kept");
});

test("cli: another account connected in the meantime is never posted to", (t) => {
  setupSync(t, config, { cachePrices: true });
  const code = "4F7QX-M9P2K";
  assert.equal(runCli([code], { tty: true, input: "3\n", exchange: { code } }).status, 0);
  const bob = { ...config, token: "bob-token", handle: "bob" };
  // Once with the code refused, as when it is run again, and once with daily posts on for bob.
  for (const other of [bob, { ...bob, posting: "daily" }]) {
    writeJson(configFile, { ...config, handle: "ana", pairedWith: crypto.createHash("sha256").update(code).digest("base64url") });
    const run = runCli([code], { tty: true, input: "\n", exchange: { code, error: "spent", meanwhile: { file: configFile, config: other } } });
    assert.equal(run.status, 1, run.stdout);
    assert.match(run.stderr, /already connected as @ana/);
    assert.match(run.stderr, /Connection or posting choice changed/);
    assert.deepEqual(JSON.parse(fs.readFileSync(configFile, "utf8")), other);
  }
});

test("cli: connecting always shows the totals first, whatever flags come along", (t) => {
  setupSync(t, config, { cachePrices: true });
  for (const post of ["once", "daily"]) {
    const refused = runCli(["4F7QX-M9P2K", "--post", post]);
    assert.equal(refused.status, 1);
    assert.match(refused.stderr, /Leave out --post/);
    assert.deepEqual(JSON.parse(fs.readFileSync(configFile, "utf8")), config);
  }
});
