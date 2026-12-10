import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import test, { after } from "node:test";
import { fileURLToPath } from "node:url";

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
const { MCP_TOOLS, daysBack, finishLogin, mcpHandle, startLogin } = await import("../bin/aitokenmaxxing.mjs");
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

function stubFetch(t, fetch) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
}

function runCli(args, { tty = false, expectUpload = false } = {}) {
  return spawnSync(process.execPath, [
    "--input-type=module", "-e", `
      import assert from "node:assert/strict";
      import { pathToFileURL } from "node:url";
      Object.defineProperty(process.stdout, "isTTY", { value: ${tty} });
      let calls = 0;
      globalThis.fetch = async (url, options) => {
        calls++;
        assert.equal(url, process.env.AITOKENMAXXING_URL + "/api/sync");
        assert.equal(options.method, "POST");
        return { ok: true, status: 200, json: async () => ({ handle: "tester" }) };
      };
      process.on("exit", () => assert.equal(calls, ${Number(expectUpload)}));
      await import(pathToFileURL(process.argv[1]).href);
    `, "--", cliFile, ...args,
  ], { encoding: "utf8", env: { ...process.env, NO_COLOR: "1" }, timeout: 10_000 });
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
  assert.deepEqual(set.inputSchema.properties.rule.enum, ["ask", "daily"]);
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

test("mcp: once posts once and daily persists before uploading", async (t) => {
  const { from, to } = setupSync(t, { ...config, posting: "ask" }, { cachePrices: true });
  const uploads = [];
  stubFetch(t, async (url, options) => {
    assert.equal(url, `${config.site}/api/sync`);
    assert.equal(options.method, "POST");
    assert.equal(options.headers.Authorization, `Bearer ${config.token}`);
    const saved = JSON.parse(fs.readFileSync(configFile, "utf8"));
    assert.deepEqual(saved, { ...config, posting: uploads.length ? "daily" : "ask" });
    uploads.push(JSON.parse(options.body));
    return { ok: true, status: 200, json: async () => ({ handle: config.handle }) };
  });

  const once = await toolResult("sync_token_usage", { post: "once" });
  assert.deepEqual(once, { handle: config.handle, profileUrl: null, days: 2, tokens: 300, postingRule: "ask" });
  assert.equal(uploads.length, 1);
  assert.deepEqual(uploads[0].days.map((day) => [day.day, day.tools]), [
    [from, [{ name: "Claude Code", tokens: 150 }]],
    [to, [{ name: "Claude Code", tokens: 150 }]],
  ]);
  assert.equal((await toolResult("sync_token_usage")).needsChoice, true);
  assert.equal((await toolResult("sync_token_usage", { post: "daily" })).postingRule, "daily");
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
  assert.deepEqual(await toolResult("set_posting_rule", { rule: "daily" }), { postingRule: "daily" });
  const connected = await toolResult("connect_start");
  assert.equal(connected.alreadyConnected, true);
  assert.equal(connected.postingRule, "daily");
  assert.deepEqual(await toolResult("set_posting_rule", { rule: "ask" }), { postingRule: "ask" });
  assert.equal((await toolResult("connect_start")).postingRule, "ask");
  assert.deepEqual(JSON.parse(fs.readFileSync(configFile, "utf8")), { ...config, posting: "ask" });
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
    assert.deepEqual(JSON.parse(set.stdout), { postingRule: rule });
    assert.deepEqual(JSON.parse(runCli(["posting", "--json"]).stdout), { postingRule: rule });
    assert.deepEqual(JSON.parse(fs.readFileSync(configFile, "utf8")), { ...config, posting: rule });
  }
  fs.rmSync(configFile);
  const disconnected = runCli(["posting"]);
  assert.equal(disconnected.status, 1);
  assert.match(disconnected.stderr, /isn't connected/);
});

test("cli: JSON and redirected sync preview, explicit approval and terminal sync post", async (t) => {
  setupSync(t, config, { cachePrices: true });
  const preview = runCli(["sync", "--json"]);
  assert.equal(preview.status, 0, preview.stderr);
  assert.deepEqual(JSON.parse(preview.stdout), await toolResult("sync_token_usage"));
  const ttyJson = runCli(["sync", "--json"], { tty: true });
  assert.equal(ttyJson.status, 0, ttyJson.stderr);
  assert.deepEqual(JSON.parse(ttyJson.stdout), JSON.parse(preview.stdout));
  const plain = runCli(["sync", "--days", "5"]);
  assert.equal(plain.status, 0, plain.stderr);
  assert.match(plain.stdout, /300 tokens/);
  assert.ok(plain.stdout.includes(`Usage dates: ${JSON.parse(preview.stdout).preview.from}`));
  assert.match(plain.stdout, /sync --days 5 --post once/);
  assert.match(plain.stdout, /sync --days 5 --post daily/);

  const terminal = runCli(["sync"], { tty: true, expectUpload: true });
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
