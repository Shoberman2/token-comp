import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

// Point config at a fresh folder before the CLI module reads its paths.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "aitokenmaxxing-agent-"));
process.env.XDG_CONFIG_HOME = path.join(tmp, "config");
const loginFile = path.join(tmp, "config", "aitokenmaxxing", "login.json");
const { MCP_TOOLS, finishLogin, mcpHandle, startLogin } = await import("../bin/aitokenmaxxing.mjs");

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
    ["get_token_usage", "get_leaderboard", "connect_start", "connect_finish", "sync_token_usage"],
  );
  for (const t of MCP_TOOLS) assert.equal(t.inputSchema.type, "object");
  assert.equal(MCP_TOOLS.find((t) => t.name === "get_token_usage").annotations.readOnlyHint, true);
});

test("mcp: errors come back as results or JSON-RPC errors, never thrown", async () => {
  const notConnected = await mcpHandle({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "sync_token_usage", arguments: {} } });
  assert.equal(notConnected.result.isError, true);
  assert.match(notConnected.result.content[0].text, /connect_start/);

  const badDays = await mcpHandle({ jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "sync_token_usage", arguments: { days: 99 } } });
  assert.equal(badDays.result.isError, true);

  const start = await mcpHandle({ jsonrpc: "2.0", id: 6, method: "tools/call", params: { name: "connect_start", arguments: {} } });
  assert.match(JSON.parse(start.result.content[0].text).url, /\/connect\?challenge=/);

  const unknownTool = await mcpHandle({ jsonrpc: "2.0", id: 7, method: "tools/call", params: { name: "rm_rf", arguments: {} } });
  assert.equal(unknownTool.error.code, -32602);
  const unknownMethod = await mcpHandle({ jsonrpc: "2.0", id: 8, method: "resources/list" });
  assert.equal(unknownMethod.error.code, -32601);
});
