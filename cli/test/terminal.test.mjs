// The posting question in a real terminal. Pipes can't show what a terminal does with keys typed
// before the question, so this runs the command in a pseudo-terminal (python3 has one built in).

import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import test, { after, before } from "node:test";
import { fileURLToPath } from "node:url";

const cliFile = fileURLToPath(new URL("../bin/aitokenmaxxing.mjs", import.meta.url));
const skip = process.platform === "win32" || spawnSync("python3", ["-c", "import pty"]).status !== 0;

// Types `early` right away, and the answer once `cue` is on the screen, a key every 0.3 seconds.
// Prints what the terminal showed.
const DRIVER = `
import os, pty, select, sys, time
early, answer, cue, command = sys.argv[1].encode(), sys.argv[2].encode(), sys.argv[3].encode(), sys.argv[4:]
pid, fd = pty.fork()
if pid == 0: os.execvp(command[0], command)
os.write(fd, early)
shown, asked, end = b"", False, time.time() + 20
while time.time() < end:
    if select.select([fd], [], [], 0.01)[0]:
        try: data = os.read(fd, 65536)
        except OSError: break
        if not data: break
        shown += data
    if not asked and cue in shown:
        asked = True
        for key in answer:
            os.write(fd, bytes([key]))
            time.sleep(0.3)
else: os.kill(pid, 9)
sys.stdout.buffer.write(shown)
`;

const home = fs.mkdtempSync(path.join(os.tmpdir(), "aitokenmaxxing-terminal-"));
let posts = 0;
const site = http.createServer((req, res) => {
  if (req.url === "/api/sync") posts++;
  res.setHeader("Content-Type", "application/json");
  req.resume().on("end", () => res.end(JSON.stringify({ token: "paired-token", handle: "ana" })));
});

before(async () => {
  await new Promise((resolve) => site.listen(0, "127.0.0.1", resolve));
  const write = (file, text) => {
    fs.mkdirSync(path.dirname(path.join(home, file)), { recursive: true });
    fs.writeFileSync(path.join(home, file), text);
  };
  write("cache/aitokenmaxxing/prices-v2.json", "{}"); // fresh, so nothing is downloaded
  write("claude/projects/p/s.jsonl", JSON.stringify({
    type: "assistant", timestamp: new Date().toISOString(), message: { model: "test-model", usage: { input_tokens: 100, output_tokens: 50 } },
  }) + "\n");
});
after(() => {
  site.close();
  fs.rmSync(home, { recursive: true, force: true });
});

async function run(early, answer, cue = "type 2 or 3") {
  posts = 0;
  const child = spawn("python3", ["-c", DRIVER, early, answer, cue, process.execPath, cliFile, "4F7QX-M9P2K"], {
    env: {
      PATH: process.env.PATH, TERM: "xterm", HOME: home, AITOKENMAXXING_HOME: home,
      AITOKENMAXXING_URL: `http://127.0.0.1:${site.address().port}`,
      XDG_CONFIG_HOME: path.join(home, "config"), XDG_CACHE_HOME: path.join(home, "cache"), XDG_DATA_HOME: path.join(home, "data"),
      CLAUDE_CONFIG_DIR: path.join(home, "claude"), CODEX_HOME: path.join(home, "codex"),
    },
  });
  let shown = "";
  child.stdout.on("data", (data) => (shown += data));
  child.stderr.on("data", (data) => (shown += data));
  await new Promise((resolve) => child.on("close", resolve));
  assert.match(shown, /Connected as/);
  return { shown, posts };
}

test("keys typed before the question never answer it", { skip }, async () => {
  // A whole early line would post, and an early 3 would turn the later Enter into "not now".
  const enter = await run("\r\r", "\x03");
  assert.equal(enter.posts, 0, enter.shown);
  assert.match(enter.shown, /Nothing posted/);
  const half = await run("3", "\r");
  assert.equal(half.posts, 1, half.shown);
});

test("a key typed as soon as the question shows is an answer", { skip }, async () => {
  for (const cue of ["public", "3  Not now"]) {
    const no = await run("", "3\r", cue);
    assert.equal(no.posts, 0, no.shown);
    assert.match(no.shown, /Nothing posted/);
  }
});

test("Enter posts once, and leaving with Ctrl-C or Ctrl-D posts nothing", { skip }, async () => {
  assert.equal((await run("", "\r")).posts, 1);
  for (const leave of ["\x03", "\x04"]) assert.equal((await run("", leave)).posts, 0);
});
